import { z } from 'zod';
import { isValidDateKey, MONTH_KEY_REGEX } from '../../shared/date.js';
import type { CategoryGroup, PaymentMode } from '../../shared/types.js';

export interface ExpenseDTO {
    id: string;
    title: string;
    amount: number;
    category: string;
    categoryLabel: string;
    categoryColor: string;
    categoryIcon: string;
    categoryGroup: CategoryGroup;
    paymentMode: PaymentMode;
    date: string;
    notes: string;
    isFixed: boolean;
    plannedItemId: string | null;
    createdAt: string;
    updatedAt: string;
}

export const paymentModeSchema = z.enum(['upi', 'card', 'netbanking', 'cash', 'wallet']);

const dateKeySchema = z
    .string()
    .trim()
    .refine(isValidDateKey, 'Date must be a valid YYYY-MM-DD calendar date');

export const createExpenseSchema = z.object({
    title: z.string().trim().min(1, 'Title is required').max(120),
    amount: z.coerce.number().finite().positive('Amount must be greater than zero').max(1_000_000_000),
    category: z.string().trim().min(1, 'Category is required').max(60),
    paymentMode: paymentModeSchema.default('upi'),
    date: dateKeySchema,
    notes: z.string().trim().max(500).default(''),
    isFixed: z.boolean().default(false),
    plannedItemId: z.string().trim().min(1).max(80).nullable().optional(),
});

export const updateExpenseSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    amount: z.coerce.number().finite().positive().max(1_000_000_000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    paymentMode: paymentModeSchema.optional(),
    date: dateKeySchema.optional(),
    notes: z.string().trim().max(500).optional(),
    isFixed: z.boolean().optional(),
});

export const listExpensesQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    month: z.string().regex(MONTH_KEY_REGEX, 'Month must be YYYY-MM').optional(),
    from: dateKeySchema.optional(),
    to: dateKeySchema.optional(),
    category: z.string().trim().max(60).optional(),
    group: z.enum(['essentials', 'lifestyle', 'financial', 'savings', 'other']).optional(),
    paymentMode: paymentModeSchema.optional(),
    sortBy: z.enum(['date', 'amount', 'title', 'createdAt']).default('date'),
    sortDir: z.enum(['asc', 'desc']).default('desc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
});

export const bulkImportExpensesSchema = z.object({
    items: z.array(createExpenseSchema).min(1, 'At least one expense row is required').max(2000, 'Import up to 2000 rows per batch'),
    skipDuplicates: z.boolean().default(true),
});

export const expenseIdParamSchema = z.object({
    id: z.string().trim().min(1).max(80),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
export type ListExpensesQuery = z.infer<typeof listExpensesQuerySchema>;
export type BulkImportExpensesInput = z.infer<typeof bulkImportExpensesSchema>;
