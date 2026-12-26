import crypto from 'node:crypto';
import { NotFoundError } from '../../shared/errors.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type { CreateRecurringInput, RecurringItemDTO, UpdateRecurringInput } from './recurring.model.js';
import type { RecurringRepository } from './recurring.repository.js';

export class RecurringService {
    constructor(
        private readonly repo: RecurringRepository,
        private readonly categories: CategoriesService,
    ) {}

    list(activeOnly = false): RecurringItemDTO[] {
        return this.repo.findAll(activeOnly);
    }

    create(input: CreateRecurringInput): RecurringItemDTO {
        const categoryId = this.categories.ensureExists(input.category);
        const now = new Date().toISOString();
        return this.repo.insert({
            id: crypto.randomUUID(),
            title: input.title,
            amount: input.amount,
            categoryId,
            dayOfMonth: input.dayOfMonth,
            paymentMode: input.paymentMode,
            notes: input.notes,
            isActive: input.isActive,
            createdAt: now,
            updatedAt: now,
        });
    }

    update(id: string, input: UpdateRecurringInput): RecurringItemDTO {
        const categoryId = input.category !== undefined ? this.categories.ensureExists(input.category) : undefined;
        const updated = this.repo.update(id, {
            title: input.title,
            amount: input.amount,
            categoryId,
            dayOfMonth: input.dayOfMonth,
            paymentMode: input.paymentMode,
            notes: input.notes,
            isActive: input.isActive,
        });
        if (!updated) throw new NotFoundError(`Recurring item "${id}" not found`);
        return updated;
    }

    delete(id: string): { deletedId: string } {
        const deleted = this.repo.delete(id);
        if (!deleted) throw new NotFoundError(`Recurring item "${id}" not found`);
        return { deletedId: id };
    }
}
