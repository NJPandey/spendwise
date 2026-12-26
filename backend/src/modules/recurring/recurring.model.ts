import { z } from 'zod';
import { paymentModeSchema } from '../expenses/expenses.model.js';
import type { PaymentMode } from '../../shared/types.js';

export interface RecurringItemDTO {
    id: string;
    title: string;
    amount: number;
    category: string;
    categoryLabel: string;
    categoryColor: string;
    categoryIcon: string;
    dayOfMonth: number;
    paymentMode: PaymentMode;
    notes: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export const createRecurringSchema = z.object({
    title: z.string().trim().min(1).max(120),
    amount: z.coerce.number().finite().positive().max(1_000_000_000),
    category: z.string().trim().min(1).max(60),
    dayOfMonth: z.coerce.number().int().min(1).max(31).default(1),
    paymentMode: paymentModeSchema.default('upi'),
    notes: z.string().trim().max(300).default(''),
    isActive: z.boolean().default(true),
});

export const updateRecurringSchema = createRecurringSchema.partial();

export const recurringIdParamSchema = z.object({
    id: z.string().trim().min(1).max(80),
});

export type CreateRecurringInput = z.infer<typeof createRecurringSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;
