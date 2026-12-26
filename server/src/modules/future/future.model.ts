import { z } from 'zod';
import { isValidDateKey, MONTH_KEY_REGEX } from '../../shared/date.js';
import type { CategoryGroup, PaymentMode } from '../../shared/types.js';
import { paymentModeSchema } from '../expenses/expenses.model.js';

export type FutureHorizon = 'day' | 'week' | 'month' | 'year';
export type FuturePriority = 'essential' | 'normal' | 'optional';
export type FutureStatus = 'planned' | 'completed' | 'skipped';

export interface FutureExpenseDTO {
    id: string;
    title: string;
    amount: number;
    category: string;
    categoryLabel: string;
    categoryColor: string;
    categoryIcon: string;
    categoryGroup: CategoryGroup;
    horizon: FutureHorizon;
    plannedDate: string;
    endDate: string | null;
    paymentMode: PaymentMode;
    priority: FuturePriority;
    status: FutureStatus;
    isRecurring: boolean;
    linkedExpenseId: string | null;
    notes: string;
    createdAt: string;
    updatedAt: string;
}

const dateKeySchema = z
    .string()
    .trim()
    .refine(isValidDateKey, 'Date must be a valid YYYY-MM-DD calendar date');

export const futureHorizonSchema = z.enum(['day', 'week', 'month', 'year']);
export const futurePrioritySchema = z.enum(['essential', 'normal', 'optional']);
export const futureStatusSchema = z.enum(['planned', 'completed', 'skipped']);

export const createFutureExpenseSchema = z.object({
    title: z.string().trim().min(1, 'Title is required').max(120),
    amount: z.coerce.number().finite().positive('Amount must be greater than zero').max(1_000_000_000),
    category: z.string().trim().min(1, 'Category is required').max(60),
    horizon: futureHorizonSchema.default('month'),
    plannedDate: dateKeySchema,
    endDate: dateKeySchema.nullable().optional(),
    paymentMode: paymentModeSchema.default('upi'),
    priority: futurePrioritySchema.default('normal'),
    isRecurring: z.boolean().default(false),
    notes: z.string().trim().max(500).default(''),
});

export const updateFutureExpenseSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    amount: z.coerce.number().finite().positive().max(1_000_000_000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    horizon: futureHorizonSchema.optional(),
    plannedDate: dateKeySchema.optional(),
    endDate: dateKeySchema.nullable().optional(),
    paymentMode: paymentModeSchema.optional(),
    priority: futurePrioritySchema.optional(),
    status: futureStatusSchema.optional(),
    isRecurring: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
});

export const listFutureQuerySchema = z.object({
    horizon: futureHorizonSchema.optional(),
    status: futureStatusSchema.optional(),
    category: z.string().trim().max(60).optional(),
    search: z.string().trim().max(100).optional(),
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
});

export const futureIdParamSchema = z.object({
    id: z.string().trim().min(1).max(80),
});

export const copyToBudgetSchema = z.object({
    monthKey: z.string().regex(MONTH_KEY_REGEX, 'Month must be YYYY-MM'),
});

export const convertFutureSchema = z.object({
    date: dateKeySchema.optional(),
    paymentMode: paymentModeSchema.optional(),
});

export type CreateFutureExpenseInput = z.infer<typeof createFutureExpenseSchema>;
export type UpdateFutureExpenseInput = z.infer<typeof updateFutureExpenseSchema>;
export type ListFutureQuery = z.infer<typeof listFutureQuerySchema>;
