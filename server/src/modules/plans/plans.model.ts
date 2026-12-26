import { z } from 'zod';
import { isValidDateKey, MONTH_KEY_REGEX } from '../../shared/date.js';
import { paymentModeSchema } from '../expenses/expenses.model.js';
import type { CategoryGroup } from '../../shared/types.js';

export const monthKeyParamSchema = z.object({
    monthKey: z.string().regex(MONTH_KEY_REGEX, 'Month must be YYYY-MM'),
});

export const itemParamSchema = z.object({
    monthKey: z.string().regex(MONTH_KEY_REGEX, 'Month must be YYYY-MM'),
    itemId: z.string().trim().min(1).max(80),
});

export const upsertPlanSchema = z.object({
    income: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
    savingsTarget: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
    notes: z.string().trim().max(1000).optional(),
    budgets: z.record(z.string(), z.coerce.number().finite().min(0).max(1_000_000_000)).optional(),
});

export const autoPlanSchema = z.object({
    income: z.coerce.number().finite().positive('Income must be greater than zero').max(1_000_000_000),
    needsRatio: z.coerce.number().min(0.1).max(0.85).default(0.5),
    wantsRatio: z.coerce.number().min(0.05).max(0.7).default(0.3),
    savingsRatio: z.coerce.number().min(0.05).max(0.8).default(0.2),
});

export const createPlannedItemSchema = z.object({
    title: z.string().trim().min(1).max(120),
    amount: z.coerce.number().finite().positive().max(1_000_000_000),
    category: z.string().trim().min(1).max(60),
    dueDate: z
        .string()
        .trim()
        .refine(isValidDateKey, 'Due date must be YYYY-MM-DD')
        .nullable()
        .optional(),
    isRecurring: z.boolean().default(false),
    notes: z.string().trim().max(300).default(''),
});

export const updatePlannedItemSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    amount: z.coerce.number().finite().positive().max(1_000_000_000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    dueDate: z
        .string()
        .trim()
        .refine(isValidDateKey, 'Due date must be YYYY-MM-DD')
        .nullable()
        .optional(),
    isRecurring: z.boolean().optional(),
    completed: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
});

export const markPaidSchema = z.object({
    logExpense: z.boolean().default(true),
    date: z
        .string()
        .trim()
        .refine(isValidDateKey, 'Date must be YYYY-MM-DD')
        .optional(),
    paymentMode: paymentModeSchema.default('upi'),
    amount: z.coerce.number().finite().positive().max(1_000_000_000).optional(),
});

export interface PlannedItemDTO {
    id: string;
    monthKey: string;
    title: string;
    amount: number;
    category: string;
    categoryLabel: string;
    categoryColor: string;
    categoryIcon: string;
    categoryGroup: CategoryGroup;
    dueDate: string | null;
    isRecurring: boolean;
    recurringTemplateId: string | null;
    completed: boolean;
    linkedExpenseId: string | null;
    notes: string;
    createdAt: string;
    updatedAt: string;
}

export interface CategoryBudgetRowDTO {
    categoryId: string;
    label: string;
    group: CategoryGroup;
    color: string;
    icon: string;
    isFixed: boolean;
    planned: number;
    actual: number;
    remaining: number;
    utilizationPct: number;
    txCount: number;
    plannedItemsTotal: number;
    status: 'unplanned' | 'ok' | 'warning' | 'over';
}

export interface MonthlyPlanDTO {
    monthKey: string;
    income: number;
    savingsTarget: number;
    notes: string;
    updatedAt: string | null;
    totals: {
        plannedAll: number;
        plannedSpending: number;
        plannedSavings: number;
        actualAll: number;
        actualSpending: number;
        actualSavings: number;
        unallocated: number;
        remainingSpendingBudget: number;
        plannedItemsTotal: number;
        plannedItemsPending: number;
        plannedItemsCompleted: number;
    };
    categoryBudgets: CategoryBudgetRowDTO[];
    groupBreakdown: Array<{
        id: CategoryGroup;
        label: string;
        shortLabel: string;
        color: string;
        targetRatio: number;
        planned: number;
        actual: number;
        actualRatioOfIncome: number;
        plannedRatioOfIncome: number;
    }>;
    plannedItems: PlannedItemDTO[];
}

export type UpsertPlanInput = z.infer<typeof upsertPlanSchema>;
export type AutoPlanInput = z.infer<typeof autoPlanSchema>;
export type CreatePlannedItemInput = z.infer<typeof createPlannedItemSchema>;
export type UpdatePlannedItemInput = z.infer<typeof updatePlannedItemSchema>;
export type MarkPaidInput = z.infer<typeof markPaidSchema>;
