import crypto from 'node:crypto';
import { NotFoundError } from '../../shared/errors.js';
import { buildPaginationMeta } from '../../shared/http.js';
import { roundMoney } from '../../shared/types.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type {
    BulkImportExpensesInput,
    CreateExpenseInput,
    ExpenseDTO,
    ListExpensesQuery,
    UpdateExpenseInput,
} from './expenses.model.js';
import type { ExpenseRecordInput, ExpensesRepository } from './expenses.repository.js';

const escapeCsv = (val: unknown): string => {
    let str = String(val ?? '');
    // Neutralize spreadsheet formula injection (CWE-1236)
    if (str.length > 0 && (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@') || str.startsWith('\t') || str.startsWith('\r'))) {
        // Leave plain numeric values like "-12.5" untouched
        if (typeof val !== 'number') {
            str = `'${str}`;
        }
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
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

    importBulk(input: BulkImportExpensesInput): {
        imported: number;
        skippedDuplicates: number;
        totalReceived: number;
    } {
        const now = new Date().toISOString();
        const existingKeys = input.skipDuplicates ? this.repo.findDuplicateKeys() : new Set<string>();
        const batchKeys = new Set<string>();
        const toInsert: ExpenseRecordInput[] = [];
        let skippedDuplicates = 0;

        for (const item of input.items) {
            const categoryId = this.categories.ensureExists(item.category);
            const key = `${item.date}|${item.title.trim().toLowerCase()}|${roundMoney(item.amount).toFixed(2)}`;
            if (input.skipDuplicates && (existingKeys.has(key) || batchKeys.has(key))) {
                skippedDuplicates++;
                continue;
            }
            batchKeys.add(key);
            toInsert.push({
                id: crypto.randomUUID(),
                title: item.title,
                amount: item.amount,
                categoryId,
                paymentMode: item.paymentMode,
                date: item.date,
                notes: item.notes,
                isFixed: item.isFixed,
                plannedItemId: item.plannedItemId ?? null,
                createdAt: now,
                updatedAt: now,
            });
        }

        const imported = toInsert.length > 0 ? this.repo.insertMany(toInsert) : 0;
        return {
            imported,
            skippedDuplicates,
            totalReceived: input.items.length,
        };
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
