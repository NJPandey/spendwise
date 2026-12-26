import { z } from 'zod';
import { isValidDateKey, MONTH_KEY_REGEX } from '../../shared/date.js';
import { categoryGroupSchema } from '../categories/categories.model.js';
import { paymentModeSchema } from '../expenses/expenses.model.js';

const legacyExpenseSchema = z.object({
    id: z.string().min(1).optional(),
    title: z.string().min(1).max(120),
    amount: z.coerce.number().finite().positive(),
    category: z.string().min(1),
    paymentMode: z.string().optional(),
    date: z.string().refine(isValidDateKey, 'Invalid expense date'),
    notes: z.string().optional().default(''),
    isFixed: z.boolean().optional().default(false),
    plannedItemId: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
});

export const backupPayloadSchema = z.union([
    // Legacy v1 array of expenses
    z.array(legacyExpenseSchema),
    // Modern v2 full backup envelope
    z.object({
        version: z.literal(2),
        exportedAt: z.string().optional(),
        customCategories: z
            .array(
                z.object({
                    id: z.string().min(1),
                    label: z.string().min(1).max(40),
                    group: categoryGroupSchema,
                    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
                    icon: z.string().min(1),
                    isFixed: z.boolean().optional().default(false),
                    createdAt: z.string().optional(),
                }),
            )
            .default([]),
        expenses: z.array(legacyExpenseSchema).default([]),
        monthlyPlans: z
            .array(
                z.object({
                    monthKey: z.string().regex(MONTH_KEY_REGEX),
                    income: z.coerce.number().finite().min(0),
                    savingsTarget: z.coerce.number().finite().min(0),
                    notes: z.string().optional().default(''),
                    updatedAt: z.string().optional(),
                    budgets: z.record(z.string(), z.coerce.number().finite().min(0)).default({}),
                    plannedItems: z
                        .array(
                            z.object({
                                id: z.string().min(1),
                                title: z.string().min(1),
                                amount: z.coerce.number().finite().positive(),
                                category: z.string().min(1),
                                dueDate: z.string().nullable().optional(),
                                isRecurring: z.boolean().optional().default(false),
                                recurringTemplateId: z.string().nullable().optional(),
                                completed: z.boolean().optional().default(false),
                                linkedExpenseId: z.string().nullable().optional(),
                                notes: z.string().optional().default(''),
                            }),
                        )
                        .default([]),
                }),
            )
            .default([]),
        recurringItems: z
            .array(
                z.object({
                    id: z.string().min(1),
                    title: z.string().min(1),
                    amount: z.coerce.number().finite().positive(),
                    category: z.string().min(1),
                    dayOfMonth: z.coerce.number().int().min(1).max(31).default(1),
                    paymentMode: paymentModeSchema.optional().default('upi'),
                    notes: z.string().optional().default(''),
                    isActive: z.boolean().optional().default(true),
                }),
            )
            .default([]),
        futureExpenses: z
            .array(
                z.object({
                    id: z.string().min(1),
                    title: z.string().min(1).max(120),
                    amount: z.coerce.number().finite().positive(),
                    category: z.string().min(1),
                    horizon: z.enum(['day', 'week', 'month', 'year']).optional().default('month'),
                    plannedDate: z.string().refine(isValidDateKey, 'Invalid future planned date'),
                    endDate: z.string().nullable().optional(),
                    paymentMode: paymentModeSchema.optional().default('upi'),
                    priority: z.enum(['essential', 'normal', 'optional']).optional().default('normal'),
                    status: z.enum(['planned', 'completed', 'skipped']).optional().default('planned'),
                    isRecurring: z.boolean().optional().default(false),
                    linkedExpenseId: z.string().nullable().optional(),
                    notes: z.string().optional().default(''),
                }),
            )
            .optional()
            .default([]),
        settings: z
            .object({
                currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
                theme: z.enum(['dark', 'light']).optional(),
                defaultMonthlyIncome: z.coerce.number().finite().min(0).optional(),
                targetSavingsRate: z.coerce.number().finite().min(0).max(90).optional(),
            })
            .optional(),
    }),
]);

export type BackupPayloadInput = z.infer<typeof backupPayloadSchema>;
