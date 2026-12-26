import crypto from 'node:crypto';
import type { AppDatabase } from '../../db/connection.js';
import { seedDatabase } from '../../db/seed.js';
import { clampDayToMonth, getCurrentMonthKey, getTodayKey, shiftMonthKey } from '../../shared/date.js';
import { normalizeCategoryId, type PaymentMode } from '../../shared/types.js';
import type { CategoriesRepository } from '../categories/categories.repository.js';
import type { ExpensesRepository } from '../expenses/expenses.repository.js';
import type { FutureRepository } from '../future/future.repository.js';
import type { PlansRepository } from '../plans/plans.repository.js';
import type { RecurringRepository } from '../recurring/recurring.repository.js';
import type { SettingsRepository } from '../settings/settings.repository.js';
import type { BackupPayloadInput } from './backup.model.js';

const VALID_MODES = new Set<PaymentMode>(['upi', 'card', 'netbanking', 'cash', 'wallet']);

export class BackupService {
    constructor(
        private readonly db: AppDatabase,
        private readonly categoriesRepo: CategoriesRepository,
        private readonly expensesRepo: ExpensesRepository,
        private readonly plansRepo: PlansRepository,
        private readonly recurringRepo: RecurringRepository,
        private readonly settingsRepo: SettingsRepository,
        private readonly futureRepo?: FutureRepository,
    ) {}

    getStats() {
        const expenses = this.expensesRepo.countAll();
        const categories = this.categoriesRepo.findAll();
        const customCategories = categories.filter((c) => !c.isSystem).length;
        const plansRaw = this.plansRepo.findAllPlansRaw();
        const recurring = this.recurringRepo.findAll().length;
        const futureExpenses = this.futureRepo ? this.futureRepo.countAll() : 0;

        return {
            expenses,
            totalCategories: categories.length,
            customCategories,
            monthlyPlans: plansRaw.headers.length,
            plannedItems: plansRaw.items.length,
            recurringItems: recurring,
            futureExpenses,
        };
    }

    exportAll() {
        const customCategories = this.categoriesRepo
            .findAll()
            .filter((c) => !c.isSystem)
            .map((c) => ({
                id: c.id,
                label: c.label,
                group: c.group,
                color: c.color,
                icon: c.icon,
                isFixed: c.isFixed,
                createdAt: c.createdAt,
            }));

        const expenses = this.expensesRepo.findAllRaw().map((e) => ({
            id: e.id,
            title: e.title,
            amount: e.amount,
            category: e.categoryId,
            paymentMode: e.paymentMode,
            date: e.date,
            notes: e.notes,
            isFixed: e.isFixed,
            plannedItemId: e.plannedItemId,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
        }));

        const { headers, budgets, items } = this.plansRepo.findAllPlansRaw();
        const monthlyPlans = headers.map((h) => {
            const bObj: Record<string, number> = {};
            for (const b of budgets) {
                if (b.month_key === h.month_key) bObj[b.category_id] = b.amount;
            }
            const pItems = items
                .filter((i) => i.month_key === h.month_key)
                .map((i) => ({
                    id: i.id,
                    title: i.title,
                    amount: i.amount,
                    category: i.category_id,
                    dueDate: i.due_date,
                    isRecurring: i.is_recurring === 1,
                    recurringTemplateId: i.recurring_template_id,
                    completed: i.completed === 1,
                    linkedExpenseId: i.linked_expense_id,
                    notes: i.notes,
                }));

            return {
                monthKey: h.month_key,
                income: h.income,
                savingsTarget: h.savings_target,
                notes: h.notes,
                updatedAt: h.updated_at,
                budgets: bObj,
                plannedItems: pItems,
            };
        });

        const recurringItems = this.recurringRepo.findAll().map((r) => ({
            id: r.id,
            title: r.title,
            amount: r.amount,
            category: r.category,
            dayOfMonth: r.dayOfMonth,
            paymentMode: r.paymentMode,
            notes: r.notes,
            isActive: r.isActive,
        }));

        const futureExpenses = this.futureRepo
            ? this.futureRepo.findAllRaw().map((f) => ({
                  id: f.id,
                  title: f.title,
                  amount: f.amount,
                  category: f.categoryId,
                  horizon: f.horizon,
                  plannedDate: f.plannedDate,
                  endDate: f.endDate,
                  paymentMode: f.paymentMode,
                  priority: f.priority,
                  status: f.status,
                  isRecurring: f.isRecurring,
                  linkedExpenseId: f.linkedExpenseId,
                  notes: f.notes,
              }))
            : [];

        return {
            version: 2 as const,
            exportedAt: new Date().toISOString(),
            customCategories,
            expenses,
            monthlyPlans,
            recurringItems,
            futureExpenses,
            settings: this.settingsRepo.get(),
        };
    }

    importAll(payload: BackupPayloadInput) {
        const now = new Date().toISOString();
        const isLegacy = Array.isArray(payload);

        const resolveCategory = (rawId: string): string => {
            const norm = normalizeCategoryId(rawId);
            return this.categoriesRepo.findById(norm) ? norm : 'others';
        };

        const resolveMode = (rawMode?: string): PaymentMode => {
            const m = (rawMode ?? 'upi').toLowerCase() as PaymentMode;
            return VALID_MODES.has(m) ? m : 'upi';
        };

        return this.db.transaction(() => {
            if (!isLegacy) {
                this.db.exec('DELETE FROM future_expenses;');
                this.db.exec('DELETE FROM planned_items;');
                this.db.exec('DELETE FROM category_budgets;');
                this.db.exec('DELETE FROM monthly_plans;');
                this.db.exec('DELETE FROM recurring_items;');
                this.db.exec('DELETE FROM expenses;');
                this.db.exec('DELETE FROM categories WHERE is_system = 0;');

                for (const c of payload.customCategories) {
                    if (!this.categoriesRepo.findById(c.id)) {
                        this.categoriesRepo.create({
                            id: c.id,
                            label: c.label,
                            group: c.group,
                            color: c.color,
                            icon: c.icon,
                            defaultShare: 0,
                            isFixed: c.isFixed ?? false,
                            isSystem: false,
                            sortOrder: 500,
                            createdAt: c.createdAt ?? now,
                        });
                    }
                }
            } else {
                // Legacy v1 array import replaces expenses only so existing plans stay safe
                this.db.exec('DELETE FROM expenses;');
            }

            const expensesInput = isLegacy ? payload : payload.expenses;
            let importedExpenses = 0;
            for (const e of expensesInput) {
                this.expensesRepo.insert({
                    id: e.id ?? crypto.randomUUID(),
                    title: e.title,
                    amount: e.amount,
                    categoryId: resolveCategory(e.category),
                    paymentMode: resolveMode(e.paymentMode),
                    date: e.date,
                    notes: e.notes ?? '',
                    isFixed: e.isFixed ?? false,
                    plannedItemId: e.plannedItemId ?? null,
                    createdAt: e.createdAt ?? now,
                    updatedAt: e.updatedAt ?? now,
                });
                importedExpenses++;
            }

            let importedPlans = 0;
            let importedRecurring = 0;

            if (!isLegacy) {
                for (const p of payload.monthlyPlans) {
                    this.plansRepo.upsertHeader(p.monthKey, p.income, p.savingsTarget, p.notes ?? '');
                    const cleanBudgets: Record<string, number> = {};
                    for (const [catId, amt] of Object.entries(p.budgets)) {
                        cleanBudgets[resolveCategory(catId)] = amt;
                    }
                    this.plansRepo.setBudgets(p.monthKey, cleanBudgets);

                    for (const item of p.plannedItems) {
                        this.plansRepo.insertPlannedItem({
                            id: item.id,
                            monthKey: p.monthKey,
                            title: item.title,
                            amount: item.amount,
                            categoryId: resolveCategory(item.category),
                            dueDate: item.dueDate ?? null,
                            isRecurring: item.isRecurring ?? false,
                            recurringTemplateId: item.recurringTemplateId ?? null,
                            completed: item.completed ?? false,
                            linkedExpenseId: item.linkedExpenseId ?? null,
                            notes: item.notes ?? '',
                        });
                    }
                    importedPlans++;
                }

                for (const r of payload.recurringItems) {
                    this.recurringRepo.insert({
                        id: r.id,
                        title: r.title,
                        amount: r.amount,
                        categoryId: resolveCategory(r.category),
                        dayOfMonth: r.dayOfMonth,
                        paymentMode: resolveMode(r.paymentMode),
                        notes: r.notes ?? '',
                        isActive: r.isActive ?? true,
                        createdAt: now,
                        updatedAt: now,
                    });
                    importedRecurring++;
                }

                if (this.futureRepo && payload.futureExpenses) {
                    for (const f of payload.futureExpenses) {
                        this.futureRepo.insert({
                            id: f.id,
                            title: f.title,
                            amount: f.amount,
                            categoryId: resolveCategory(f.category),
                            horizon: f.horizon ?? 'month',
                            plannedDate: f.plannedDate,
                            endDate: f.endDate ?? null,
                            paymentMode: resolveMode(f.paymentMode),
                            priority: f.priority ?? 'normal',
                            status: f.status ?? 'planned',
                            isRecurring: f.isRecurring ?? false,
                            linkedExpenseId: f.linkedExpenseId ?? null,
                            notes: f.notes ?? '',
                            createdAt: now,
                            updatedAt: now,
                        });
                    }
                }

                if (payload.settings) {
                    const entries: Record<string, string> = {};
                    if (payload.settings.currency) entries.currency = payload.settings.currency;
                    if (payload.settings.theme) entries.theme = payload.settings.theme;
                    if (payload.settings.defaultMonthlyIncome !== undefined) {
                        entries.defaultMonthlyIncome = String(payload.settings.defaultMonthlyIncome);
                    }
                    if (payload.settings.targetSavingsRate !== undefined) {
                        entries.targetSavingsRate = String(payload.settings.targetSavingsRate);
                    }
                    if (Object.keys(entries).length > 0) this.settingsRepo.setMany(entries);
                }
            }

            return {
                mode: isLegacy ? 'legacy-v1-expenses' : 'full-v2',
                importedExpenses,
                importedPlans,
                importedRecurring,
                stats: this.getStats(),
            };
        });
    }

    resetAll() {
        this.db.transaction(() => {
            this.db.exec('DELETE FROM future_expenses;');
            this.db.exec('DELETE FROM planned_items;');
            this.db.exec('DELETE FROM category_budgets;');
            this.db.exec('DELETE FROM monthly_plans;');
            this.db.exec('DELETE FROM recurring_items;');
            this.db.exec('DELETE FROM expenses;');
            this.db.exec('DELETE FROM categories WHERE is_system = 0;');
            this.db.exec('DELETE FROM settings;');
            seedDatabase(this.db);
        });
        return { reset: true, stats: this.getStats() };
    }

    seedDemo() {
        const now = new Date();
        const curMonth = getCurrentMonthKey(now);
        const prevMonth = shiftMonthKey(curMonth, -1);
        const twoBack = shiftMonthKey(curMonth, -2);
        const todayDay = Math.max(1, now.getDate());
        const d = (monthKey: string, dayOffsetFromEnd: number) =>
            clampDayToMonth(monthKey, Math.max(1, Math.min(todayDay, dayOffsetFromEnd)));
        const iso = now.toISOString();

        return this.db.transaction(() => {
            // Reset first so demo seed is always crisp and repeatable
            this.db.exec('DELETE FROM future_expenses;');
            this.db.exec('DELETE FROM planned_items;');
            this.db.exec('DELETE FROM category_budgets;');
            this.db.exec('DELETE FROM monthly_plans;');
            this.db.exec('DELETE FROM recurring_items;');
            this.db.exec('DELETE FROM expenses;');

            this.settingsRepo.setMany({ defaultMonthlyIncome: '120000', targetSavingsRate: '22' });

            // Current month plan + realistic category budgets
            this.plansRepo.upsertHeader(curMonth, 120000, 26000, 'Sample monthly plan — feel free to edit or reset.');
            this.plansRepo.setBudgets(curMonth, {
                housing: 28000,
                groceries: 10000,
                utilities: 5500,
                transport: 5000,
                healthcare: 3000,
                insurance: 2500,
                dining: 7500,
                shopping: 8000,
                entertainment: 4000,
                subscriptions: 2000,
                personal_care: 3500,
                travel: 5000,
                savings: 12000,
                investments: 16000,
            });

            // Previous month plan
            this.plansRepo.upsertHeader(prevMonth, 120000, 24000, '');
            this.plansRepo.setBudgets(prevMonth, {
                housing: 28000,
                groceries: 10000,
                utilities: 5500,
                dining: 8000,
                shopping: 9000,
                investments: 16000,
                savings: 10000,
            });

            // Recurring templates
            const recurringTemplates: Array<[string, number, string, number, PaymentMode]> = [
                ['Apartment Rent', 28000, 'housing', 1, 'netbanking'],
                ['Nifty 50 Index SIP', 16000, 'investments', 5, 'netbanking'],
                ['Fiber Broadband', 999, 'utilities', 10, 'upi'],
                ['Health Insurance', 2500, 'insurance', 15, 'card'],
                ['Streaming & Cloud Bundle', 1499, 'subscriptions', 18, 'card'],
            ];
            for (const [title, amount, categoryId, dayOfMonth, paymentMode] of recurringTemplates) {
                const tplId = crypto.randomUUID();
                this.recurringRepo.insert({
                    id: tplId,
                    title,
                    amount,
                    categoryId,
                    dayOfMonth,
                    paymentMode,
                    notes: 'Sample recurring bill',
                    isActive: true,
                    createdAt: iso,
                    updatedAt: iso,
                });
                const isDueSoonOrLater = dayOfMonth >= todayDay;
                this.plansRepo.insertPlannedItem({
                    id: crypto.randomUUID(),
                    monthKey: curMonth,
                    title,
                    amount,
                    categoryId,
                    dueDate: clampDayToMonth(curMonth, dayOfMonth),
                    isRecurring: true,
                    recurringTemplateId: tplId,
                    completed: !isDueSoonOrLater,
                    linkedExpenseId: null,
                    notes: '',
                });
            }

            // Current month transactions (realistic Spendee-style daily timeline!)
            const curTxs: Array<[string, number, string, PaymentMode, number, boolean, string]> = [
                ['Apartment Rent', 28000, 'housing', 'netbanking', 1, true, 'Monthly flat rent'],
                ['Nifty 50 Index SIP', 16000, 'investments', 'netbanking', 2, true, 'Auto-debit'],
                ['Emergency Reserve Transfer', 12000, 'savings', 'netbanking', 3, true, 'High-yield savings'],
                ['Fresh Market Groceries', 3450, 'groceries', 'upi', Math.max(1, todayDay - 10), false, 'Vegetables & pantry'],
                ['Metro & Cab Commute', 1250, 'transport', 'wallet', Math.max(1, todayDay - 9), false, 'Office rides'],
                ['Fiber Broadband & Mobile', 1598, 'utilities', 'upi', Math.max(1, todayDay - 8), true, ''],
                ['Specialty Coffee & Brunch', 1180, 'dining', 'card', Math.max(1, todayDay - 7), false, 'Weekend catch-up'],
                ['Running Shoes & Tees', 6490, 'shopping', 'card', Math.max(1, todayDay - 5), false, 'Seasonal sale'],
                ['Electricity Bill', 2840, 'utilities', 'upi', Math.max(1, todayDay - 4), true, ''],
                ['Weekly Groceries', 2680, 'groceries', 'upi', Math.max(1, todayDay - 3), false, ''],
                ['Concert & Movie Night', 2950, 'entertainment', 'card', Math.max(1, todayDay - 2), false, ''],
                ['Gym & Wellness Pass', 2400, 'personal_care', 'upi', Math.max(1, todayDay - 2), false, ''],
                ['Thai Bistro Dinner', 3120, 'dining', 'card', Math.max(1, todayDay - 1), false, 'Friends night out'],
                ['Auto & Fuel Top-up', 1420, 'transport', 'cash', Math.max(1, todayDay - 1), false, ''],
                ['Morning Espresso', 320, 'dining', 'upi', todayDay, false, 'Cafe near office'],
                ['Organic Fruits', 640, 'groceries', 'upi', todayDay, false, 'Quick restock'],
            ];

            for (const [title, amount, categoryId, paymentMode, day, isFixed, notes] of curTxs) {
                this.expensesRepo.insert({
                    id: crypto.randomUUID(),
                    title,
                    amount,
                    categoryId,
                    paymentMode,
                    date: d(curMonth, day),
                    notes,
                    isFixed,
                    plannedItemId: null,
                    createdAt: iso,
                    updatedAt: iso,
                });
            }

            // Previous months for meaningful MoM & 6-month trend curves
            const histTxs: Array<[string, string, number, string, PaymentMode, string]> = [
                [prevMonth, 'Apartment Rent', 28000, 'housing', 'netbanking', `${prevMonth}-01`],
                [prevMonth, 'Groceries & Pantry', 9400, 'groceries', 'upi', `${prevMonth}-06`],
                [prevMonth, 'Dining & Delivery', 9800, 'dining', 'card', `${prevMonth}-11`],
                [prevMonth, 'Online Shopping', 11200, 'shopping', 'card', `${prevMonth}-15`],
                [prevMonth, 'Bills & Internet', 4950, 'utilities', 'upi', `${prevMonth}-18`],
                [prevMonth, 'Fuel & Transit', 4300, 'transport', 'wallet', `${prevMonth}-21`],
                [prevMonth, 'Index SIP', 16000, 'investments', 'netbanking', `${prevMonth}-05`],
                [prevMonth, 'Savings Transfer', 10000, 'savings', 'netbanking', `${prevMonth}-05`],
                [twoBack, 'Apartment Rent', 28000, 'housing', 'netbanking', `${twoBack}-01`],
                [twoBack, 'Groceries', 8800, 'groceries', 'upi', `${twoBack}-09`],
                [twoBack, 'Travel Weekend Trip', 9500, 'travel', 'card', `${twoBack}-14`],
                [twoBack, 'Dining Out', 7100, 'dining', 'card', `${twoBack}-20`],
                [twoBack, 'Index SIP', 15000, 'investments', 'netbanking', `${twoBack}-05`],
                [twoBack, 'Savings Transfer', 9000, 'savings', 'netbanking', `${twoBack}-05`],
            ];
            for (const [_, title, amount, categoryId, paymentMode, date] of histTxs) {
                void _;
                this.expensesRepo.insert({
                    id: crypto.randomUUID(),
                    title,
                    amount,
                    categoryId,
                    paymentMode,
                    date,
                    notes: '',
                    isFixed: categoryId === 'housing' || categoryId === 'investments' || categoryId === 'savings',
                    plannedItemId: null,
                    createdAt: iso,
                    updatedAt: iso,
                });
            }

            if (this.futureRepo) {
                const addDaysKey = (days: number) => {
                    const dt = new Date(now.getTime());
                    dt.setDate(dt.getDate() + days);
                    return getTodayKey(dt);
                };
                const nextM1 = shiftMonthKey(curMonth, 1);
                const nextM2 = shiftMonthKey(curMonth, 2);
                const nextM4 = shiftMonthKey(curMonth, 4);
                const futureSeeds: Array<[string, number, string, 'day' | 'week' | 'month' | 'year', string, PaymentMode, 'essential' | 'normal' | 'optional', boolean, string]> = [
                    ['Fresh Groceries Restock', 1800, 'groceries', 'day', addDaysKey(1), 'upi', 'essential', false, 'Weekly veggies & milk'],
                    ['Dentist Routine Checkup', 1200, 'healthcare', 'day', addDaysKey(3), 'card', 'essential', false, 'Evening slot'],
                    ['Weekend Dinner with Friends', 2400, 'dining', 'week', addDaysKey(5), 'card', 'optional', false, 'Birthday meetup'],
                    ['Car Fuel & Wash', 2600, 'transport', 'week', addDaysKey(10), 'wallet', 'normal', false, 'Highway trip prep'],
                    ['Home Maintenance & Filters', 3500, 'housing', 'month', `${nextM1}-08`, 'upi', 'normal', false, 'Water purifier service'],
                    ['Annual Health Checkup Pack', 4999, 'healthcare', 'month', `${nextM2}-12`, 'card', 'essential', false, 'Preventive labs'],
                    ['Goa Long Weekend Trip', 22000, 'travel', 'month', `${nextM4}-18`, 'card', 'optional', false, 'Flights + homestay'],
                    ['Annual Term & Vehicle Insurance', 18500, 'insurance', 'year', clampDayToMonth(shiftMonthKey(curMonth, 6), 15), 'netbanking', 'essential', true, 'Yearly renewal'],
                    ['Laptop Upgrade Fund', 45000, 'shopping', 'year', clampDayToMonth(shiftMonthKey(curMonth, 9), 20), 'card', 'optional', false, 'Planned annual purchase'],
                ];
                for (const [title, amount, categoryId, horizon, plannedDate, paymentMode, priority, isRecurring, notes] of futureSeeds) {
                    this.futureRepo.insert({
                        id: crypto.randomUUID(),
                        title,
                        amount,
                        categoryId,
                        horizon,
                        plannedDate,
                        endDate: null,
                        paymentMode,
                        priority,
                        status: 'planned',
                        isRecurring,
                        linkedExpenseId: null,
                        notes,
                        createdAt: iso,
                        updatedAt: iso,
                    });
                }
            }

            return { seeded: true, stats: this.getStats() };
        });
    }
}
