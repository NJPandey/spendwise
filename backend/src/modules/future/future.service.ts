import crypto from 'node:crypto';
import type { AppDatabase } from '../../db/connection.js';
import { clampDayToMonth, getCurrentMonthKey, getMonthDateBounds, getTodayKey, shiftMonthKey } from '../../shared/date.js';
import { ConflictError, NotFoundError } from '../../shared/errors.js';
import { roundMoney } from '../../shared/types.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type { ExpensesRepository } from '../expenses/expenses.repository.js';
import type { PlansRepository } from '../plans/plans.repository.js';
import type { RecurringRepository } from '../recurring/recurring.repository.js';
import type { SettingsRepository } from '../settings/settings.repository.js';
import type {
    CreateFutureExpenseInput,
    FutureExpenseDTO,
    ListFutureQuery,
    UpdateFutureExpenseInput,
} from './future.model.js';
import type { FutureRepository } from './future.repository.js';

function addDays(base: Date, days: number): Date {
    const dt = new Date(base.getTime());
    dt.setDate(dt.getDate() + days);
    return dt;
}

function getStartOfWeek(d: Date): Date {
    const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = (dt.getDay() + 6) % 7; // Monday start
    dt.setDate(dt.getDate() - diff);
    return dt;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export class FutureService {
    constructor(
        private readonly db: AppDatabase,
        private readonly repo: FutureRepository,
        private readonly categories: CategoriesService,
        private readonly expensesRepo: ExpensesRepository,
        private readonly recurringRepo: RecurringRepository,
        private readonly plansRepo: PlansRepository,
        private readonly settingsRepo: SettingsRepository,
    ) {}

    list(query: ListFutureQuery = {}): FutureExpenseDTO[] {
        return this.repo.findMany(query);
    }

    getById(id: string): FutureExpenseDTO {
        const item = this.repo.findById(id);
        if (!item) throw new NotFoundError(`Future expense "${id}" not found`);
        return item;
    }

    create(input: CreateFutureExpenseInput): FutureExpenseDTO {
        const categoryId = this.categories.ensureExists(input.category);
        const now = new Date().toISOString();
        return this.repo.insert({
            id: crypto.randomUUID(),
            title: input.title,
            amount: input.amount,
            categoryId,
            horizon: input.horizon,
            plannedDate: input.plannedDate,
            endDate: input.endDate ?? null,
            paymentMode: input.paymentMode,
            priority: input.priority,
            status: 'planned',
            isRecurring: input.isRecurring,
            linkedExpenseId: null,
            notes: input.notes,
            createdAt: now,
            updatedAt: now,
        });
    }

    update(id: string, input: UpdateFutureExpenseInput): FutureExpenseDTO {
        const categoryId = input.category !== undefined ? this.categories.ensureExists(input.category) : undefined;
        const updated = this.repo.update(id, {
            title: input.title,
            amount: input.amount,
            categoryId,
            horizon: input.horizon,
            plannedDate: input.plannedDate,
            endDate: input.endDate,
            paymentMode: input.paymentMode,
            priority: input.priority,
            status: input.status,
            isRecurring: input.isRecurring,
            notes: input.notes,
        });
        if (!updated) throw new NotFoundError(`Future expense "${id}" not found`);
        return updated;
    }

    delete(id: string): { deletedId: string } {
        const deleted = this.repo.delete(id);
        if (!deleted) throw new NotFoundError(`Future expense "${id}" not found`);
        return { deletedId: id };
    }

    convertToExpense(id: string, options: { date?: string; paymentMode?: FutureExpenseDTO['paymentMode'] } = {}) {
        const now = new Date().toISOString();
        return this.db.transaction(() => {
            const item = this.getById(id);
            if (item.status === 'completed' && item.linkedExpenseId) {
                throw new ConflictError('This future plan item has already been logged as an expense.');
            }
            const expense = this.expensesRepo.insert({
                id: crypto.randomUUID(),
                title: item.title,
                amount: item.amount,
                categoryId: item.category,
                paymentMode: options.paymentMode ?? item.paymentMode,
                date: options.date ?? item.plannedDate,
                notes: item.notes ? `${item.notes} (from Future Plan)` : 'Logged from Future Plan',
                isFixed: item.isRecurring,
                plannedItemId: null,
                createdAt: now,
                updatedAt: now,
            });
            const updated = this.repo.update(id, {
                status: 'completed',
                linkedExpenseId: expense.id,
            })!;
            return { futureItem: updated, expense };
        });
    }

    copyToBudget(monthKey: string): { monthKey: string; addedCount: number; skippedCount: number } {
        const { start, end } = getMonthDateBounds(monthKey);
        const items = this.repo.findMany({ from: start, to: end, status: 'planned' });
        const settings = this.settingsRepo.get();

        return this.db.transaction(() => {
            const existingHeader = this.plansRepo.getHeader(monthKey);
            if (!existingHeader) {
                const defaultSavingsTarget = roundMoney(
                    (settings.defaultMonthlyIncome * settings.targetSavingsRate) / 100,
                );
                this.plansRepo.upsertHeader(monthKey, settings.defaultMonthlyIncome, defaultSavingsTarget, '');
            }
            const existing = this.plansRepo.getPlannedItems(monthKey);
            const existingKeys = new Set(
                existing.map((e) => `${e.title.trim().toLowerCase()}|${e.dueDate ?? ''}|${roundMoney(e.amount).toFixed(2)}`),
            );

            let addedCount = 0;
            let skippedCount = 0;
            for (const f of items) {
                const key = `${f.title.trim().toLowerCase()}|${f.plannedDate}|${roundMoney(f.amount).toFixed(2)}`;
                if (existingKeys.has(key)) {
                    skippedCount++;
                    continue;
                }
                this.plansRepo.insertPlannedItem({
                    id: crypto.randomUUID(),
                    monthKey,
                    title: f.title,
                    amount: f.amount,
                    categoryId: f.category,
                    dueDate: f.plannedDate,
                    isRecurring: f.isRecurring,
                    recurringTemplateId: null,
                    completed: false,
                    linkedExpenseId: null,
                    notes: f.notes,
                });
                addedCount++;
            }
            return { monthKey, addedCount, skippedCount };
        });
    }

    getForecast(now = new Date()) {
        const allItems = this.repo.findMany();
        const activeItems = allItems.filter((i) => i.status !== 'skipped');
        const recurring = this.recurringRepo.findAll().filter((r) => r.isActive);
        const settings = this.settingsRepo.get();
        const monthlyIncome = settings.defaultMonthlyIncome;
        const monthlyRecurringTotal = roundMoney(recurring.reduce((s, r) => s + r.amount, 0));

        const plannedItems = allItems.filter((i) => i.status === 'planned');
        const totalPlanned = roundMoney(plannedItems.reduce((s, i) => s + i.amount, 0));
        const totalEssential = roundMoney(
            plannedItems.filter((i) => i.priority === 'essential').reduce((s, i) => s + i.amount, 0),
        );
        const totalOptional = roundMoney(
            plannedItems.filter((i) => i.priority === 'optional').reduce((s, i) => s + i.amount, 0),
        );
        const completedTotal = roundMoney(
            allItems.filter((i) => i.status === 'completed').reduce((s, i) => s + i.amount, 0),
        );

        // Next 14 days
        const days = [];
        for (let i = 0; i < 14; i++) {
            const dt = addDays(now, i);
            const dateKey = getTodayKey(dt);
            const dayNum = dt.getDate();
            const items = activeItems.filter((f) => f.plannedDate === dateKey);
            const recDue = recurring.filter((r) => {
                const mk = dateKey.slice(0, 7);
                return clampDayToMonth(mk, r.dayOfMonth) === dateKey;
            });
            const plannedAmount = roundMoney(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
            const recurringAmount = roundMoney(recDue.reduce((s, r) => s + r.amount, 0));
            days.push({
                date: dateKey,
                label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DAY_SHORT[dt.getDay()]} ${dayNum}`,
                shortDay: DAY_SHORT[dt.getDay()],
                dayNum,
                monthShort: MONTH_SHORT[dt.getMonth()],
                plannedAmount,
                recurringAmount,
                totalOutflow: roundMoney(plannedAmount + recurringAmount),
                items,
                recurringDue: recDue,
            });
        }

        // Next 8 weeks
        const weekStart0 = getStartOfWeek(now);
        const weeks = [];
        for (let w = 0; w < 8; w++) {
            const ws = addDays(weekStart0, w * 7);
            const we = addDays(ws, 6);
            const startKey = getTodayKey(ws);
            const endKey = getTodayKey(we);
            const items = activeItems.filter((f) => f.plannedDate >= startKey && f.plannedDate <= endKey);
            const plannedAmount = roundMoney(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
            const essentialAmount = roundMoney(
                items.filter((x) => x.status === 'planned' && x.priority === 'essential').reduce((s, x) => s + x.amount, 0),
            );
            let recurringAmount = 0;
            for (let d = 0; d < 7; d++) {
                const dk = getTodayKey(addDays(ws, d));
                const mk = dk.slice(0, 7);
                for (const r of recurring) {
                    if (clampDayToMonth(mk, r.dayOfMonth) === dk) recurringAmount += r.amount;
                }
            }
            recurringAmount = roundMoney(recurringAmount);
            weeks.push({
                weekIndex: w + 1,
                label: w === 0 ? 'This Week' : w === 1 ? 'Next Week' : `Week ${w + 1}`,
                rangeLabel: `${ws.getDate()} ${MONTH_SHORT[ws.getMonth()]} – ${we.getDate()} ${MONTH_SHORT[we.getMonth()]}`,
                startDate: startKey,
                endDate: endKey,
                plannedAmount,
                essentialAmount,
                recurringAmount,
                totalOutflow: roundMoney(plannedAmount + recurringAmount),
                items,
            });
        }

        // Next 12 months + yearly rollup headers fetched in a single batch query
        const curMonth = getCurrentMonthKey(now);
        const forecastMonthKeys = Array.from({ length: 12 }, (_, m) => shiftMonthKey(curMonth, m));
        const yearSet = new Set<string>([String(now.getFullYear()), String(now.getFullYear() + 1)]);
        for (const f of activeItems) yearSet.add(f.plannedDate.slice(0, 4));
        const sortedYears = [...yearSet].sort();
        const yearMonthKeys: string[] = [];
        for (const yr of sortedYears) {
            for (let m = 1; m <= 12; m++) {
                yearMonthKeys.push(`${yr}-${String(m).padStart(2, '0')}`);
            }
        }
        const headersByMonth = this.plansRepo.getHeadersForMonths([...forecastMonthKeys, ...yearMonthKeys]);

        const months = forecastMonthKeys.map((mk) => {
            const { start, end } = getMonthDateBounds(mk);
            const items = activeItems.filter((f) => f.plannedDate >= start && f.plannedDate <= end);
            const plannedAmount = roundMoney(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
            const header = headersByMonth.get(mk) ?? null;
            const income = header && header.income > 0 ? header.income : monthlyIncome;
            const totalOutflow = roundMoney(plannedAmount + monthlyRecurringTotal);
            const [yr, mo] = mk.split('-').map(Number);
            const monthIdx = (mo ?? 1) - 1;
            return {
                monthKey: mk,
                label: `${MONTH_SHORT[monthIdx]} ${yr}`,
                shortLabel: MONTH_SHORT[monthIdx],
                year: yr,
                income,
                plannedAmount,
                recurringAmount: monthlyRecurringTotal,
                totalOutflow,
                projectedSurplus: roundMoney(income - totalOutflow),
                items,
            };
        });

        // Yearly rollups (respect per-month monthly_plans.income overrides)
        const years = sortedYears.map((yr) => {
            const items = activeItems.filter((f) => f.plannedDate.startsWith(yr));
            const plannedAmount = roundMoney(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
            const recurringAnnual = roundMoney(monthlyRecurringTotal * 12);
            let incomeAnnual = 0;
            for (let m = 1; m <= 12; m++) {
                const mk = `${yr}-${String(m).padStart(2, '0')}`;
                const header = headersByMonth.get(mk);
                incomeAnnual += header && header.income > 0 ? header.income : monthlyIncome;
            }
            incomeAnnual = roundMoney(incomeAnnual);
            const quarters = [1, 2, 3, 4].map((q) => {
                const mStart = String((q - 1) * 3 + 1).padStart(2, '0');
                const mEnd = String(q * 3).padStart(2, '0');
                const qItems = items.filter((f) => {
                    const mm = f.plannedDate.slice(5, 7);
                    return mm >= mStart && mm <= mEnd && f.status === 'planned';
                });
                return {
                    quarter: `Q${q}`,
                    amount: roundMoney(qItems.reduce((s, x) => s + x.amount, 0)),
                    count: qItems.length,
                };
            });
            return {
                year: yr,
                incomeAnnual,
                plannedAmount,
                recurringAnnual,
                totalOutflow: roundMoney(plannedAmount + recurringAnnual),
                projectedSurplus: roundMoney(incomeAnnual - plannedAmount - recurringAnnual),
                quarters,
                items,
            };
        });

        return {
            summary: {
                monthlyIncome,
                monthlyRecurringTotal,
                totalPlanned,
                totalEssential,
                totalOptional,
                completedTotal,
                itemCount: plannedItems.length,
                next12MonthsOutflow: roundMoney(months.reduce((s, m) => s + m.totalOutflow, 0)),
                next12MonthsIncome: roundMoney(months.reduce((s, m) => s + m.income, 0)),
                next12MonthsSurplus: roundMoney(months.reduce((s, m) => s + m.projectedSurplus, 0)),
            },
            days,
            weeks,
            months,
            years,
            items: allItems,
        };
    }
}
