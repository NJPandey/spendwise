import crypto from 'node:crypto';
import type { AppDatabase } from '../../db/connection.js';
import { clampDayToMonth, getTodayKey, shiftMonthKey } from '../../shared/date.js';
import { NotFoundError, ValidationError } from '../../shared/errors.js';
import { CATEGORY_GROUPS, GROUP_ORDER, roundMoney, type CategoryGroup } from '../../shared/types.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type { ExpensesRepository } from '../expenses/expenses.repository.js';
import type { RecurringRepository } from '../recurring/recurring.repository.js';
import type { SettingsRepository } from '../settings/settings.repository.js';
import type {
    AutoPlanInput,
    CategoryBudgetRowDTO,
    CreatePlannedItemInput,
    MarkPaidInput,
    MonthlyPlanDTO,
    PlannedItemDTO,
    UpdatePlannedItemInput,
    UpsertPlanInput,
} from './plans.model.js';
import type { PlansRepository } from './plans.repository.js';

export class PlansService {
    constructor(
        private readonly db: AppDatabase,
        private readonly repo: PlansRepository,
        private readonly categories: CategoriesService,
        private readonly expensesRepo: ExpensesRepository,
        private readonly recurringRepo: RecurringRepository,
        private readonly settingsRepo: SettingsRepository,
    ) {}

    getPlan(monthKey: string): MonthlyPlanDTO {
        const header = this.repo.getHeader(monthKey);
        const settings = this.settingsRepo.get();
        const income = header ? roundMoney(header.income) : roundMoney(settings.defaultMonthlyIncome);
        const savingsTarget = header
            ? roundMoney(header.savings_target)
            : roundMoney((income * settings.targetSavingsRate) / 100);
        const notes = header?.notes ?? '';

        const allCategories = this.categories.listFlat();
        const budgetsMap = this.repo.getBudgets(monthKey);
        const actualsMap = this.expensesRepo.sumByCategoryForMonth(monthKey);
        const plannedItems = this.repo.getPlannedItems(monthKey);

        const plannedItemsByCat = new Map<string, number>();
        for (const item of plannedItems) {
            plannedItemsByCat.set(item.category, roundMoney((plannedItemsByCat.get(item.category) ?? 0) + item.amount));
        }

        const categoryBudgets: CategoryBudgetRowDTO[] = allCategories.map((cat) => {
            const planned = budgetsMap.get(cat.id) ?? 0;
            const actualInfo = actualsMap.get(cat.id);
            const actual = actualInfo?.total ?? 0;
            const txCount = actualInfo?.count ?? 0;
            const remaining = roundMoney(planned - actual);
            const utilizationPct = planned > 0 ? roundMoney((actual / planned) * 100) : actual > 0 ? 100 : 0;

            let status: CategoryBudgetRowDTO['status'] = 'unplanned';
            if (planned > 0) {
                if (actual > planned) status = 'over';
                else if (actual / planned >= 0.8) status = 'warning';
                else status = 'ok';
            } else if (actual > 0) {
                status = 'warning';
            }

            return {
                categoryId: cat.id,
                label: cat.label,
                group: cat.group,
                color: cat.color,
                icon: cat.icon,
                isFixed: cat.isFixed,
                planned,
                actual,
                remaining,
                utilizationPct,
                txCount,
                plannedItemsTotal: plannedItemsByCat.get(cat.id) ?? 0,
                status,
            };
        });

        let plannedAll = 0;
        let plannedSpending = 0;
        let plannedSavings = 0;
        let actualAll = 0;
        let actualSpending = 0;
        let actualSavings = 0;

        const groupTotals = new Map<CategoryGroup, { planned: number; actual: number }>();
        for (const g of GROUP_ORDER) groupTotals.set(g, { planned: 0, actual: 0 });

        for (const row of categoryBudgets) {
            plannedAll += row.planned;
            actualAll += row.actual;
            if (row.group === 'savings') {
                plannedSavings += row.planned;
                actualSavings += row.actual;
            } else {
                plannedSpending += row.planned;
                actualSpending += row.actual;
            }
            const gt = groupTotals.get(row.group)!;
            gt.planned += row.planned;
            gt.actual += row.actual;
        }

        const plannedItemsTotal = roundMoney(plannedItems.reduce((s, i) => s + i.amount, 0));
        const plannedItemsCompleted = roundMoney(
            plannedItems.filter((i) => i.completed).reduce((s, i) => s + i.amount, 0),
        );
        const plannedItemsPending = roundMoney(plannedItemsTotal - plannedItemsCompleted);

        return {
            monthKey,
            income,
            savingsTarget,
            notes,
            updatedAt: header?.updated_at ?? null,
            totals: {
                plannedAll: roundMoney(plannedAll),
                plannedSpending: roundMoney(plannedSpending),
                plannedSavings: roundMoney(plannedSavings),
                actualAll: roundMoney(actualAll),
                actualSpending: roundMoney(actualSpending),
                actualSavings: roundMoney(actualSavings),
                unallocated: roundMoney(income - plannedAll),
                remainingSpendingBudget: roundMoney(plannedSpending - actualSpending),
                plannedItemsTotal,
                plannedItemsPending,
                plannedItemsCompleted,
            },
            categoryBudgets,
            groupBreakdown: GROUP_ORDER.map((groupId) => {
                const g = CATEGORY_GROUPS[groupId];
                const t = groupTotals.get(groupId)!;
                return {
                    id: groupId,
                    label: g.label,
                    shortLabel: g.shortLabel,
                    color: g.color,
                    targetRatio: g.targetRatio,
                    planned: roundMoney(t.planned),
                    actual: roundMoney(t.actual),
                    actualRatioOfIncome: income > 0 ? roundMoney((t.actual / income) * 100) : 0,
                    plannedRatioOfIncome: income > 0 ? roundMoney((t.planned / income) * 100) : 0,
                };
            }),
            plannedItems,
        };
    }

    upsertPlan(monthKey: string, input: UpsertPlanInput): MonthlyPlanDTO {
        this.db.transaction(() => {
            const existing = this.repo.getHeader(monthKey);
            const settings = this.settingsRepo.get();
            const income = input.income ?? existing?.income ?? settings.defaultMonthlyIncome;
            const savingsTarget =
                input.savingsTarget ?? existing?.savings_target ?? roundMoney((income * settings.targetSavingsRate) / 100);
            const notes = input.notes ?? existing?.notes ?? '';

            this.repo.upsertHeader(monthKey, income, savingsTarget, notes);

            if (input.budgets) {
                const validatedBudgets: Record<string, number> = {};
                for (const [catId, amount] of Object.entries(input.budgets)) {
                    const normalized = this.categories.ensureExists(catId);
                    validatedBudgets[normalized] = amount;
                }
                this.repo.setBudgets(monthKey, validatedBudgets);
            }
        });
        return this.getPlan(monthKey);
    }

    autoPlan(monthKey: string, input: AutoPlanInput): MonthlyPlanDTO {
        const sumRatio = input.needsRatio + input.wantsRatio + input.savingsRatio;
        if (Math.abs(sumRatio - 1) > 0.02) {
            throw new ValidationError('Needs, Wants, and Savings ratios must sum to 100%');
        }

        const allCats = this.categories.listFlat();
        const needsCats = allCats.filter(
            (c) => (c.group === 'essentials' || c.group === 'financial') && c.defaultShare > 0,
        );
        const wantsCats = allCats.filter((c) => c.group === 'lifestyle' && c.defaultShare > 0);
        const savingsCats = allCats.filter((c) => c.group === 'savings' && c.defaultShare > 0);

        const allocateGroup = (cats: typeof allCats, groupTotal: number, target: Record<string, number>) => {
            const shareSum = cats.reduce((s, c) => s + c.defaultShare, 0);
            if (shareSum <= 0) return;
            for (const cat of cats) {
                // Round to nearest 50/100 for clean human-friendly budget figures
                const raw = (cat.defaultShare / shareSum) * groupTotal;
                const rounded = Math.round(raw / 100) * 100;
                if (rounded > 0) target[cat.id] = rounded;
            }
        };

        const budgets: Record<string, number> = {};
        allocateGroup(needsCats, input.income * input.needsRatio, budgets);
        allocateGroup(wantsCats, input.income * input.wantsRatio, budgets);
        allocateGroup(savingsCats, input.income * input.savingsRatio, budgets);

        const savingsTarget = roundMoney(input.income * input.savingsRatio);

        this.db.transaction(() => {
            const existing = this.repo.getHeader(monthKey);
            this.repo.upsertHeader(monthKey, input.income, savingsTarget, existing?.notes ?? '');
            this.repo.replaceAllBudgets(monthKey, budgets);
        });

        return this.getPlan(monthKey);
    }

    copyFromPrevious(monthKey: string): MonthlyPlanDTO {
        const prevMonth = shiftMonthKey(monthKey, -1);
        const prevHeader = this.repo.getHeader(prevMonth);
        const prevBudgets = this.repo.getBudgets(prevMonth);
        const prevItems = this.repo.getPlannedItems(prevMonth);

        if (!prevHeader && prevBudgets.size === 0 && prevItems.length === 0) {
            throw new NotFoundError(`No plan found for previous month (${prevMonth}) to copy`);
        }

        this.db.transaction(() => {
            if (prevHeader) {
                this.repo.upsertHeader(monthKey, prevHeader.income, prevHeader.savings_target, prevHeader.notes);
            } else {
                this.repo.ensureHeader(monthKey);
            }

            if (prevBudgets.size > 0) {
                const obj: Record<string, number> = {};
                for (const [k, v] of prevBudgets.entries()) obj[k] = v;
                this.repo.setBudgets(monthKey, obj);
            }

            // Copy recurring planned items while avoiding duplicates (by templateId or manual key)
            const existingTargetItems = this.repo.getPlannedItems(monthKey);
            const existingTemplateIds = new Set<string>();
            const existingManualKeys = new Set<string>();
            for (const existing of existingTargetItems) {
                if (existing.recurringTemplateId) {
                    existingTemplateIds.add(existing.recurringTemplateId);
                } else {
                    existingManualKeys.add(
                        `${existing.title.trim().toLowerCase()}|${existing.dueDate ?? ''}|${roundMoney(existing.amount).toFixed(2)}`,
                    );
                }
            }

            for (const item of prevItems.filter((i) => i.isRecurring)) {
                const day = item.dueDate ? Number(item.dueDate.slice(8, 10)) : 1;
                const dueDate = clampDayToMonth(monthKey, day || 1);
                const templateId = item.recurringTemplateId;
                if (templateId) {
                    if (existingTemplateIds.has(templateId)) continue;
                    existingTemplateIds.add(templateId);
                } else {
                    const manualKey = `${item.title.trim().toLowerCase()}|${dueDate}|${roundMoney(item.amount).toFixed(2)}`;
                    if (existingManualKeys.has(manualKey)) continue;
                    existingManualKeys.add(manualKey);
                }

                this.repo.insertPlannedItem({
                    id: crypto.randomUUID(),
                    monthKey,
                    title: item.title,
                    amount: item.amount,
                    categoryId: item.category,
                    dueDate,
                    isRecurring: true,
                    recurringTemplateId: templateId,
                    completed: false,
                    linkedExpenseId: null,
                    notes: item.notes,
                });
            }
        });

        return this.getPlan(monthKey);
    }

    applyRecurringTemplates(monthKey: string): { addedCount: number; plan: MonthlyPlanDTO } {
        const templates = this.recurringRepo.findAll(true);
        let addedCount = 0;

        this.db.transaction(() => {
            this.repo.ensureHeader(monthKey);
            for (const tpl of templates) {
                if (this.repo.hasTemplateInMonth(monthKey, tpl.id)) continue;
                this.repo.insertPlannedItem({
                    id: crypto.randomUUID(),
                    monthKey,
                    title: tpl.title,
                    amount: tpl.amount,
                    categoryId: tpl.category,
                    dueDate: clampDayToMonth(monthKey, tpl.dayOfMonth),
                    isRecurring: true,
                    recurringTemplateId: tpl.id,
                    completed: false,
                    linkedExpenseId: null,
                    notes: tpl.notes,
                });
                addedCount++;
            }
        });

        return { addedCount, plan: this.getPlan(monthKey) };
    }

    addPlannedItem(monthKey: string, input: CreatePlannedItemInput): PlannedItemDTO {
        const categoryId = this.categories.ensureExists(input.category);
        return this.db.transaction(() => {
            this.repo.ensureHeader(monthKey);
            return this.repo.insertPlannedItem({
                id: crypto.randomUUID(),
                monthKey,
                title: input.title,
                amount: input.amount,
                categoryId,
                dueDate: input.dueDate ?? null,
                isRecurring: input.isRecurring,
                recurringTemplateId: null,
                completed: false,
                linkedExpenseId: null,
                notes: input.notes,
            });
        });
    }

    updatePlannedItem(monthKey: string, itemId: string, input: UpdatePlannedItemInput): PlannedItemDTO {
        const categoryId = input.category !== undefined ? this.categories.ensureExists(input.category) : undefined;
        const updated = this.repo.updatePlannedItem(monthKey, itemId, {
            title: input.title,
            amount: input.amount,
            categoryId,
            dueDate: input.dueDate,
            isRecurring: input.isRecurring,
            completed: input.completed,
            notes: input.notes,
        });
        if (!updated) throw new NotFoundError(`Planned item "${itemId}" not found`);
        return updated;
    }

    markItemPaid(monthKey: string, itemId: string, input: MarkPaidInput) {
        return this.db.transaction(() => {
            const item = this.repo.getPlannedItemById(monthKey, itemId);
            if (!item) throw new NotFoundError(`Planned item "${itemId}" not found`);

            let expense = null;
            let linkedExpenseId = item.linkedExpenseId;

            if (input.logExpense && !item.linkedExpenseId) {
                const now = new Date().toISOString();
                const date = input.date ?? item.dueDate ?? getTodayKey();
                expense = this.expensesRepo.insert({
                    id: crypto.randomUUID(),
                    title: item.title,
                    amount: input.amount ?? item.amount,
                    categoryId: item.category,
                    paymentMode: input.paymentMode,
                    date,
                    notes: item.notes || `Planned item for ${monthKey}`,
                    isFixed: item.isRecurring,
                    plannedItemId: item.id,
                    createdAt: now,
                    updatedAt: now,
                });
                linkedExpenseId = expense.id;
            }

            const updatedItem = this.repo.updatePlannedItem(monthKey, itemId, {
                completed: true,
                linkedExpenseId,
            })!;

            return { item: updatedItem, expense };
        });
    }

    deletePlannedItem(monthKey: string, itemId: string): { deletedId: string } {
        const deleted = this.repo.deletePlannedItem(monthKey, itemId);
        if (!deleted) throw new NotFoundError(`Planned item "${itemId}" not found`);
        return { deletedId: itemId };
    }
}
