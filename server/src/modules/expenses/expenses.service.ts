import crypto from 'node:crypto';
import { NotFoundError } from '../../shared/errors.js';
import { buildPaginationMeta } from '../../shared/http.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type {
    CreateExpenseInput,
    ExpenseDTO,
    ListExpensesQuery,
    UpdateExpenseInput,
} from './expenses.model.js';
import type { ExpensesRepository } from './expenses.repository.js';

const escapeCsv = (val: unknown): string => {
    let str = String(val ?? '');
    // Neutralize spreadsheet formula injection (CWE-1236)
    if (str.length > 0 && (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@') || str.startsWith('\t') || str.startsWith('\r'))) {
        // Leave plain numeric values like "-12.5" untouched
        if (typeof val !== 'number') {
            str = `'${str}`;
        }
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

export class ExpensesService {
    constructor(
        private readonly repo: ExpensesRepository,
        private readonly categories: CategoriesService,
    ) {}

    list(query: ListExpensesQuery) {
        const { items, total, totalAmount } = this.repo.findMany(query);
        return {
            data: items,
            meta: {
                ...buildPaginationMeta(total, query.page, query.limit),
                totalAmount,
            },
        };
    }

    getById(id: string): ExpenseDTO {
        const item = this.repo.findById(id);
        if (!item) throw new NotFoundError(`Expense "${id}" not found`);
        return item;
    }

    create(input: CreateExpenseInput): ExpenseDTO {
        const categoryId = this.categories.ensureExists(input.category);
        const now = new Date().toISOString();
        return this.repo.insert({
            id: crypto.randomUUID(),
            title: input.title,
            amount: input.amount,
            categoryId,
            paymentMode: input.paymentMode,
            date: input.date,
            notes: input.notes,
            isFixed: input.isFixed,
            plannedItemId: input.plannedItemId ?? null,
            createdAt: now,
            updatedAt: now,
        });
    }

    update(id: string, input: UpdateExpenseInput): ExpenseDTO {
        const categoryId = input.category !== undefined ? this.categories.ensureExists(input.category) : undefined;
        const updated = this.repo.update(id, {
            title: input.title,
            amount: input.amount,
            categoryId,
            paymentMode: input.paymentMode,
            date: input.date,
            notes: input.notes,
            isFixed: input.isFixed,
        });
        if (!updated) throw new NotFoundError(`Expense "${id}" not found`);
        return updated;
    }

    delete(id: string): { deletedId: string } {
        const deleted = this.repo.delete(id);
        if (!deleted) throw new NotFoundError(`Expense "${id}" not found`);
        return { deletedId: id };
    }

    exportCsv(query: Partial<ListExpensesQuery>): string {
        const rows = this.repo.findAllForExport(query);
        const header = ['Date', 'Title', 'Category', 'Group', 'Amount', 'Payment Mode', 'Type', 'Notes'];
        const lines = [header.join(',')];
        for (const r of rows) {
            lines.push(
                [
                    r.date,
                    r.title,
                    r.categoryLabel,
                    r.categoryGroup,
                    r.amount,
                    r.paymentMode,
                    r.isFixed ? 'Fixed' : 'Variable',
                    r.notes,
                ]
                    .map(escapeCsv)
                    .join(','),
            );
        }
        return lines.join('\n');
    }
}
