import type { AppDatabase } from '../../db/connection.js';
import { normalizeCategoryId, roundMoney, type CategoryGroup, type PaymentMode } from '../../shared/types.js';
import type {
    FutureExpenseDTO,
    FutureHorizon,
    FuturePriority,
    FutureStatus,
    ListFutureQuery,
} from './future.model.js';

interface FutureJoinedRow {
    id: string;
    title: string;
    amount: number;
    category_id: string;
    horizon: FutureHorizon;
    planned_date: string;
    end_date: string | null;
    payment_mode: PaymentMode;
    priority: FuturePriority;
    status: FutureStatus;
    is_recurring: number;
    linked_expense_id: string | null;
    notes: string;
    created_at: string;
    updated_at: string;
    category_label: string;
    category_color: string;
    category_icon: string;
    category_group: CategoryGroup;
}

const SELECT_WITH_CATEGORY = `
    SELECT
        f.id, f.title, f.amount, f.category_id, f.horizon, f.planned_date, f.end_date,
        f.payment_mode, f.priority, f.status, f.is_recurring, f.linked_expense_id, f.notes,
        f.created_at, f.updated_at,
        c.label AS category_label,
        c.color AS category_color,
        c.icon AS category_icon,
        c.grp AS category_group
    FROM future_expenses f
    INNER JOIN categories c ON c.id = f.category_id
`;

const mapRow = (r: FutureJoinedRow): FutureExpenseDTO => ({
    id: r.id,
    title: r.title,
    amount: roundMoney(r.amount),
    category: r.category_id,
    categoryLabel: r.category_label,
    categoryColor: r.category_color,
    categoryIcon: r.category_icon,
    categoryGroup: r.category_group,
    horizon: r.horizon,
    plannedDate: r.planned_date,
    endDate: r.end_date,
    paymentMode: r.payment_mode,
    priority: r.priority,
    status: r.status,
    isRecurring: r.is_recurring === 1,
    linkedExpenseId: r.linked_expense_id,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

export interface FutureRecordInput {
    id: string;
    title: string;
    amount: number;
    categoryId: string;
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

export class FutureRepository {
    constructor(private readonly db: AppDatabase) {}

    findMany(query: ListFutureQuery = {}): FutureExpenseDTO[] {
        const conditions: string[] = [];
        const params: (string | number)[] = [];

        if (query.horizon) {
            conditions.push('f.horizon = ?');
            params.push(query.horizon);
        }
        if (query.status) {
            conditions.push('f.status = ?');
            params.push(query.status);
        }
        if (query.category) {
            conditions.push('f.category_id = ?');
            params.push(normalizeCategoryId(query.category));
        }
        if (query.from) {
            conditions.push('f.planned_date >= ?');
            params.push(query.from);
        }
        if (query.to) {
            conditions.push('f.planned_date <= ?');
            params.push(query.to);
        }
        if (query.search) {
            const like = `%${query.search.toLowerCase()}%`;
            conditions.push('(LOWER(f.title) LIKE ? OR LOWER(f.notes) LIKE ? OR LOWER(c.label) LIKE ?)');
            params.push(like, like, like);
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const rows = this.db
            .prepare(`${SELECT_WITH_CATEGORY} ${whereSql} ORDER BY f.planned_date ASC, f.created_at ASC`)
            .all(...params) as unknown as FutureJoinedRow[];
        return rows.map(mapRow);
    }

    findAllRaw(): FutureRecordInput[] {
        const rows = this.db
            .prepare('SELECT * FROM future_expenses ORDER BY planned_date ASC, created_at ASC')
            .all() as Array<{
            id: string;
            title: string;
            amount: number;
            category_id: string;
            horizon: FutureHorizon;
            planned_date: string;
            end_date: string | null;
            payment_mode: PaymentMode;
            priority: FuturePriority;
            status: FutureStatus;
            is_recurring: number;
            linked_expense_id: string | null;
            notes: string;
            created_at: string;
            updated_at: string;
        }>;
        return rows.map((r) => ({
            id: r.id,
            title: r.title,
            amount: roundMoney(r.amount),
            categoryId: r.category_id,
            horizon: r.horizon,
            plannedDate: r.planned_date,
            endDate: r.end_date,
            paymentMode: r.payment_mode,
            priority: r.priority,
            status: r.status,
            isRecurring: r.is_recurring === 1,
            linkedExpenseId: r.linked_expense_id,
            notes: r.notes,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }));
    }

    findById(id: string): FutureExpenseDTO | null {
        const row = this.db
            .prepare(`${SELECT_WITH_CATEGORY} WHERE f.id = ?`)
            .get(id) as unknown as FutureJoinedRow | undefined;
        return row ? mapRow(row) : null;
    }

    insert(record: FutureRecordInput): FutureExpenseDTO {
        this.db
            .prepare(`
                INSERT INTO future_expenses (
                    id, title, amount, category_id, horizon, planned_date, end_date,
                    payment_mode, priority, status, is_recurring, linked_expense_id,
                    notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                record.id,
                record.title,
                roundMoney(record.amount),
                record.categoryId,
                record.horizon,
                record.plannedDate,
                record.endDate,
                record.paymentMode,
                record.priority,
                record.status,
                record.isRecurring ? 1 : 0,
                record.linkedExpenseId,
                record.notes,
                record.createdAt,
                record.updatedAt,
            );
        return this.findById(record.id)!;
    }

    update(
        id: string,
        updates: Partial<
            Pick<
                FutureRecordInput,
                | 'title'
                | 'amount'
                | 'categoryId'
                | 'horizon'
                | 'plannedDate'
                | 'endDate'
                | 'paymentMode'
                | 'priority'
                | 'status'
                | 'isRecurring'
                | 'linkedExpenseId'
                | 'notes'
            >
        >,
    ): FutureExpenseDTO | null {
        const existing = this.findById(id);
        if (!existing) return null;
        const now = new Date().toISOString();
        this.db
            .prepare(`
                UPDATE future_expenses
                SET title = ?, amount = ?, category_id = ?, horizon = ?, planned_date = ?, end_date = ?,
                    payment_mode = ?, priority = ?, status = ?, is_recurring = ?, linked_expense_id = ?,
                    notes = ?, updated_at = ?
                WHERE id = ?
            `)
            .run(
                updates.title ?? existing.title,
                roundMoney(updates.amount ?? existing.amount),
                updates.categoryId ?? existing.category,
                updates.horizon ?? existing.horizon,
                updates.plannedDate ?? existing.plannedDate,
                updates.endDate !== undefined ? updates.endDate : existing.endDate,
                updates.paymentMode ?? existing.paymentMode,
                updates.priority ?? existing.priority,
                updates.status ?? existing.status,
                (updates.isRecurring ?? existing.isRecurring) ? 1 : 0,
                updates.linkedExpenseId !== undefined ? updates.linkedExpenseId : existing.linkedExpenseId,
                updates.notes ?? existing.notes,
                now,
                id,
            );
        return this.findById(id);
    }

    delete(id: string): boolean {
        const res = this.db.prepare('DELETE FROM future_expenses WHERE id = ?').run(id);
        return Number(res.changes) > 0;
    }

    countAll(): number {
        const row = this.db.prepare('SELECT COUNT(*) AS c FROM future_expenses').get() as { c: number };
        return row.c;
    }
}
