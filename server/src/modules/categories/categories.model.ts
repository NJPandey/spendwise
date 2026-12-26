import { z } from 'zod';
import type { CategoryGroup } from '../../shared/types.js';

export interface CategoryDTO {
    id: string;
    label: string;
    group: CategoryGroup;
    color: string;
    icon: string;
    defaultShare: number;
    isFixed: boolean;
    isSystem: boolean;
    sortOrder: number;
    createdAt: string;
}

export const categoryGroupSchema = z.enum(['essentials', 'lifestyle', 'financial', 'savings', 'other']);

export const createCategorySchema = z.object({
    label: z.string().trim().min(2, 'Category name must be at least 2 characters').max(40),
    group: categoryGroupSchema,
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a valid hex code').default('#6366f1'),
    icon: z.string().trim().min(1).max(40).default('MoreHorizontal'),
    isFixed: z.boolean().default(false),
});

export const updateCategorySchema = z.object({
    label: z.string().trim().min(2).max(40).optional(),
    group: categoryGroupSchema.optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    icon: z.string().trim().min(1).max(40).optional(),
    isFixed: z.boolean().optional(),
});

export const categoryIdParamSchema = z.object({
    id: z.string().trim().min(1).max(60),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
