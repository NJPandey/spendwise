import { z } from 'zod';

export interface SettingsDTO {
    currency: 'INR' | 'USD' | 'EUR' | 'GBP';
    theme: 'dark' | 'light';
    defaultMonthlyIncome: number;
    targetSavingsRate: number;
}

export const updateSettingsSchema = z.object({
    currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional(),
    theme: z.enum(['dark', 'light']).optional(),
    defaultMonthlyIncome: z.number().finite().min(0).max(1_000_000_000).optional(),
    targetSavingsRate: z.number().finite().min(0).max(90).optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
