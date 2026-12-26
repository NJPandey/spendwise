import type { AppDatabase } from '../../db/connection.js';
import { roundMoney, type PaymentMode } from '../../shared/types.js';
import type { RecurringItemDTO } from './recurring.model.js';

interface RecurringJoinedRow {
    id: string;
    title: string;
    amount: number;
    category_id: string;
    day_of_month: number;
    payment_mode: PaymentMode;
    notes: string;
    is_active: number;
    created_at: string;
    updated_at: string;
    category_label: string;
    category_color: string;
    category_icon: string;
}

const SELECT_SQL = `
    SELECT r.*, c.label AS category_label, c.color AS category_color, c.icon AS category_icon
    FROM recurring_items r
    INNER JOIN categories c ON c.id = r.category_id
`;

const mapRow = (r: RecurringJoinedRow): RecurringItemDTO => ({
    id: r.id,
    title: r.title,
    amount: roundMoney(r.amount),
    category: r.category_id,
    categoryLabel: r.category_label,
    categoryColor: r.category_color,
    categoryIcon: r.category_icon,
    dayOfMonth: r.day_of_month,
    paymentMode: r.payment_mode,
    notes: r.notes,
    isActive: r.is_active === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

export interface RecurringRecordInput {
    id: string;
    title: string;
    amount: number;
    categoryId: string;
    dayOfMonth: number;
    paymentMode: PaymentMode;
    notes: string;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export class RecurringRepository {
    constructor(private readonly db: AppDatabase) {}

    findAll(activeOnly = false): RecurringItemDTO[] {
        const sql = activeOnly
            ? `${SELECT_SQL} WHERE r.is_active = 1 ORDER BY r.day_of_month ASC, r.title ASC`
            : `${SELECT_SQL} ORDER BY r.is_active DESC, r.day_of_month ASC, r.title ASC`;
        const rows = this.db.prepare(sql).all() as unknown as RecurringJoinedRow[];
        return rows.map(mapRow);
    }

    findById(id: string): RecurringItemDTO | null {
        const row = this.db
            .prepare(`${SELECT_SQL} WHERE r.id = ?`)
            .get(id) as unknown as RecurringJoinedRow | undefined;
        return row ? mapRow(row) : null;
    }

    insert(record: RecurringRecordInput): RecurringItemDTO {
        this.db
            .prepare(`
                INSERT INTO recurring_items (
                    id, title, amount, category_id, day_of_month, payment_mode, notes, is_active, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                record.id,
                record.title,
                roundMoney(record.amount),
                record.categoryId,
                record.dayOfMonth,
                record.paymentMode,
                record.notes,
                record.isActive ? 1 : 0,
                record.createdAt,
                record.updatedAt,
            );
        return this.findById(record.id)!;
    }

    update(id: string, updates: Partial<Omit<RecurringRecordInput, 'id' | 'createdAt' | 'updatedAt'>>): RecurringItemDTO | null {
        const existing = this.findById(id);
        if (!existing) return null;
        const now = new Date().toISOString();
        this.db
            .prepare(`
                UPDATE recurring_items
                SET title = ?, amount = ?, category_id = ?, day_of_month = ?, payment_mode = ?,
                    notes = ?, is_active = ?, updated_at = ?
                WHERE id = ?
            `)
            .run(
                updates.title ?? existing.title,
                roundMoney(updates.amount ?? existing.amount),
                updates.categoryId ?? existing.category,
                updates.dayOfMonth ?? existing.dayOfMonth,
                updates.paymentMode ?? existing.paymentMode,
                updates.notes ?? existing.notes,
                (updates.isActive ?? existing.isActive) ? 1 : 0,
                now,
                id,
            );
        return this.findById(id);
    }

    delete(id: string): boolean {
        const res = this.db.prepare('DELETE FROM recurring_items WHERE id = ?').run(id);
        return Number(res.changes) > 0;
    }
}
