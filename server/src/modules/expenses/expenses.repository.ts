import type { AppDatabase } from '../../db/connection.js';
import { getMonthDateBounds } from '../../shared/date.js';
import { normalizeCategoryId, roundMoney, type CategoryGroup, type PaymentMode } from '../../shared/types.js';
import type { ExpenseDTO, ListExpensesQuery } from './expenses.model.js';

interface ExpenseJoinedRow {
    id: string;
    title: string;
    amount: number;
    category_id: string;
    payment_mode: PaymentMode;
    date: string;
    notes: string;
    is_fixed: number;
    planned_item_id: string | null;
    created_at: string;
    updated_at: string;
    category_label: string;
    category_color: string;
    category_icon: string;
    category_group: CategoryGroup;
}

const SELECT_WITH_CATEGORY = `
    SELECT
        e.id, e.title, e.amount, e.category_id, e.payment_mode, e.date, e.notes,
        e.is_fixed, e.planned_item_id, e.created_at, e.updated_at,
        c.label AS category_label,
        c.color AS category_color,
        c.icon AS category_icon,
        c.grp AS category_group
    FROM expenses e
    INNER JOIN categories c ON c.id = e.category_id
`;

const SORT_COLUMN_MAP: Record<ListExpensesQuery['sortBy'], string> = {
    date: 'e.date',
    amount: 'e.amount',
    title: 'e.title',
    createdAt: 'e.created_at',
};

const mapRow = (r: ExpenseJoinedRow): ExpenseDTO => ({
    id: r.id,
    title: r.title,
    amount: roundMoney(r.amount),
    category: r.category_id,
    categoryLabel: r.category_label,
    categoryColor: r.category_color,
    categoryIcon: r.category_icon,
    categoryGroup: r.category_group,
    paymentMode: r.payment_mode,
    date: r.date,
    notes: r.notes,
    isFixed: r.is_fixed === 1,
    plannedItemId: r.planned_item_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

function buildWhereClause(query: Partial<ListExpensesQuery>): { whereSql: string; params: (string | number)[] } {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (query.month) {
        const { start, end } = getMonthDateBounds(query.month);
        conditions.push('e.date >= ? AND e.date <= ?');
        params.push(start, end);
    }
    if (query.from) {
        conditions.push('e.date >= ?');
        params.push(query.from);
    }
    if (query.to) {
        conditions.push('e.date <= ?');
        params.push(query.to);
    }
    if (query.category) {
        conditions.push('e.category_id = ?');
        params.push(normalizeCategoryId(query.category));
    }
    if (query.group) {
        conditions.push('c.grp = ?');
        params.push(query.group);
    }
    if (query.paymentMode) {
        conditions.push('e.payment_mode = ?');
        params.push(query.paymentMode);
    }
    if (query.search) {
        const like = `%${query.search.toLowerCase()}%`;
        conditions.push('(LOWER(e.title) LIKE ? OR LOWER(e.notes) LIKE ? OR LOWER(c.label) LIKE ?)');
        params.push(like, like, like);
    }

    return {
        whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
        params,
    };
}

export interface ExpenseRecordInput {
    id: string;
    title: string;
    amount: number;
    categoryId: string;
    paymentMode: PaymentMode;
    date: string;
    notes: string;
    isFixed: boolean;
    plannedItemId: string | null;
    createdAt: string;
    updatedAt: string;
}

export class ExpensesRepository {
    constructor(private readonly db: AppDatabase) {}

    findMany(query: ListExpensesQuery): { items: ExpenseDTO[]; total: number; totalAmount: number } {
        const { whereSql, params } = buildWhereClause(query);
        const sortCol = SORT_COLUMN_MAP[query.sortBy];
        const sortDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';
        const offset = (query.page - 1) * query.limit;

        const aggRow = this.db
            .prepare(`
                SELECT COUNT(*) AS cnt, COALESCE(SUM(e.amount), 0) AS total_amount
                FROM expenses e
                INNER JOIN categories c ON c.id = e.category_id
                ${whereSql}
            `)
            .get(...params) as { cnt: number; total_amount: number };

        const rows = this.db
            .prepare(`
                ${SELECT_WITH_CATEGORY}
                ${whereSql}
                ORDER BY ${sortCol} ${sortDir}, e.created_at DESC
                LIMIT ? OFFSET ?
            `)
            .all(...params, query.limit, offset) as unknown as ExpenseJoinedRow[];

        return {
            items: rows.map(mapRow),
            total: aggRow.cnt,
            totalAmount: roundMoney(aggRow.total_amount),
        };
    }

    findAllRaw(): ExpenseRecordInput[] {
        const rows = this.db
            .prepare('SELECT * FROM expenses ORDER BY date DESC, created_at DESC')
            .all() as Array<{
            id: string;
            title: string;
            amount: number;
            category_id: string;
            payment_mode: PaymentMode;
            date: string;
            notes: string;
            is_fixed: number;
            planned_item_id: string | null;
            created_at: string;
            updated_at: string;
        }>;

        return rows.map((r) => ({
            id: r.id,
            title: r.title,
            amount: roundMoney(r.amount),
            categoryId: r.category_id,
            paymentMode: r.payment_mode,
            date: r.date,
            notes: r.notes,
            isFixed: r.is_fixed === 1,
            plannedItemId: r.planned_item_id,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }));
    }

    findAllForExport(query: Partial<ListExpensesQuery>): ExpenseDTO[] {
        const { whereSql, params } = buildWhereClause(query);
        const rows = this.db
            .prepare(`
                ${SELECT_WITH_CATEGORY}
                ${whereSql}
                ORDER BY e.date DESC, e.created_at DESC
            `)
            .all(...params) as unknown as ExpenseJoinedRow[];
        return rows.map(mapRow);
    }

    findById(id: string): ExpenseDTO | null {
        const row = this.db
            .prepare(`${SELECT_WITH_CATEGORY} WHERE e.id = ?`)
            .get(id) as unknown as ExpenseJoinedRow | undefined;
        return row ? mapRow(row) : null;
    }

    insert(record: ExpenseRecordInput): ExpenseDTO {
        this.db
            .prepare(`
                INSERT INTO expenses (
                    id, title, amount, category_id, payment_mode, date, notes,
                    is_fixed, planned_item_id, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                record.id,
                record.title,
                roundMoney(record.amount),
                record.categoryId,
                record.paymentMode,
                record.date,
                record.notes,
                record.isFixed ? 1 : 0,
                record.plannedItemId,
                record.createdAt,
                record.updatedAt,
            );
        return this.findById(record.id)!;
    }

    update(
        id: string,
        updates: Partial<Pick<ExpenseRecordInput, 'title' | 'amount' | 'categoryId' | 'paymentMode' | 'date' | 'notes' | 'isFixed'>>,
    ): ExpenseDTO | null {
        const existing = this.findById(id);
        if (!existing) return null;

        const now = new Date().toISOString();
        this.db
            .prepare(`
                UPDATE expenses
                SET title = ?, amount = ?, category_id = ?, payment_mode = ?,
                    date = ?, notes = ?, is_fixed = ?, updated_at = ?
                WHERE id = ?
            `)
            .run(
                updates.title ?? existing.title,
                roundMoney(updates.amount ?? existing.amount),
                updates.categoryId ?? existing.category,
                updates.paymentMode ?? existing.paymentMode,
                updates.date ?? existing.date,
                updates.notes ?? existing.notes,
                (updates.isFixed ?? existing.isFixed) ? 1 : 0,
                now,
                id,
            );
        return this.findById(id);
    }

    delete(id: string): boolean {
        return this.db.transaction(() => {
            const now = new Date().toISOString();
            // Keep planned_items and future_expenses consistent when a linked expense is removed
            this.db
                .prepare(`
                    UPDATE planned_items
                    SET completed = 0, linked_expense_id = NULL, updated_at = ?
                    WHERE linked_expense_id = ?
                `)
                .run(now, id);
            this.db
                .prepare(`
                    UPDATE future_expenses
                    SET status = 'planned', linked_expense_id = NULL, updated_at = ?
                    WHERE linked_expense_id = ?
                `)
                .run(now, id);
            const res = this.db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
            return Number(res.changes) > 0;
        });
    }

    findDuplicateKeys(): Set<string> {
        const rows = this.db
            .prepare('SELECT date, title, amount FROM expenses')
            .all() as Array<{ date: string; title: string; amount: number }>;
        const keys = new Set<string>();
        for (const r of rows) {
            keys.add(`${r.date}|${r.title.trim().toLowerCase()}|${roundMoney(r.amount).toFixed(2)}`);
        }
        return keys;
    }

    insertMany(records: ExpenseRecordInput[]): number {
        return this.db.transaction(() => {
            const stmt = this.db.prepare(`
                INSERT INTO expenses (
                    id, title, amount, category_id, payment_mode, date, notes,
                    is_fixed, planned_item_id, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            for (const record of records) {
                stmt.run(
                    record.id,
                    record.title,
                    roundMoney(record.amount),
                    record.categoryId,
                    record.paymentMode,
                    record.date,
                    record.notes,
                    record.isFixed ? 1 : 0,
                    record.plannedItemId,
                    record.createdAt,
                    record.updatedAt,
                );
            }
            return records.length;
        });
    }

    sumByDateRange(start: string, end: string): number {
        const row = this.db
            .prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE date >= ? AND date <= ?')
            .get(start, end) as { total: number };
        return roundMoney(row.total);
    }

    sumByCategoryForMonth(monthKey: string): Map<string, { total: number; count: number; fixedTotal: number; variableTotal: number }> {
        const { start, end } = getMonthDateBounds(monthKey);
        const rows = this.db
            .prepare(`
                SELECT
                    category_id,
                    COUNT(*) AS cnt,
                    COALESCE(SUM(amount), 0) AS total,
                    COALESCE(SUM(CASE WHEN is_fixed = 1 THEN amount ELSE 0 END), 0) AS fixed_total,
                    COALESCE(SUM(CASE WHEN is_fixed = 0 THEN amount ELSE 0 END), 0) AS variable_total
                FROM expenses
                WHERE date >= ? AND date <= ?
                GROUP BY category_id
            `)
            .all(start, end) as Array<{
            category_id: string;
            cnt: number;
            total: number;
            fixed_total: number;
            variable_total: number;
        }>;

        const map = new Map<string, { total: number; count: number; fixedTotal: number; variableTotal: number }>();
        for (const r of rows) {
            map.set(r.category_id, {
                total: roundMoney(r.total),
                count: r.cnt,
                fixedTotal: roundMoney(r.fixed_total),
                variableTotal: roundMoney(r.variable_total),
            });
        }
        return map;
    }

    sumAllTimeByCategory(): Array<{ categoryId: string; total: number; count: number }> {
        const rows = this.db
            .prepare(`
                SELECT category_id, COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
                FROM expenses
                GROUP BY category_id
                ORDER BY total DESC
            `)
            .all() as Array<{ category_id: string; cnt: number; total: number }>;
        return rows.map((r) => ({
            categoryId: r.category_id,
            total: roundMoney(r.total),
            count: r.cnt,
        }));
    }

    sumByMonthRange(startMonthKey: string, endMonthKey: string): Map<string, { total: number; savingsTotal: number; needsTotal: number; wantsTotal: number; debtTotal: number }> {
        const { start } = getMonthDateBounds(startMonthKey);
        const { end } = getMonthDateBounds(endMonthKey);
        const rows = this.db
            .prepare(`
                SELECT
                    SUBSTR(e.date, 1, 7) AS month_key,
                    COALESCE(SUM(e.amount), 0) AS total,
                    COALESCE(SUM(CASE WHEN c.grp = 'savings' THEN e.amount ELSE 0 END), 0) AS savings_total,
                    COALESCE(SUM(CASE WHEN c.grp = 'essentials' THEN e.amount ELSE 0 END), 0) AS needs_total,
                    COALESCE(SUM(CASE WHEN c.grp = 'lifestyle' THEN e.amount ELSE 0 END), 0) AS wants_total,
                    COALESCE(SUM(CASE WHEN c.grp = 'financial' THEN e.amount ELSE 0 END), 0) AS debt_total
                FROM expenses e
                INNER JOIN categories c ON c.id = e.category_id
                WHERE e.date >= ? AND e.date <= ?
                GROUP BY month_key
                ORDER BY month_key ASC
            `)
            .all(start, end) as Array<{
            month_key: string;
            total: number;
            savings_total: number;
            needs_total: number;
            wants_total: number;
            debt_total: number;
        }>;

        const map = new Map<string, { total: number; savingsTotal: number; needsTotal: number; wantsTotal: number; debtTotal: number }>();
        for (const r of rows) {
            map.set(r.month_key, {
                total: roundMoney(r.total),
                savingsTotal: roundMoney(r.savings_total),
                needsTotal: roundMoney(r.needs_total),
                wantsTotal: roundMoney(r.wants_total),
                debtTotal: roundMoney(r.debt_total),
            });
        }
        return map;
    }

    countAll(): number {
        const row = this.db.prepare('SELECT COUNT(*) AS c FROM expenses').get() as { c: number };
        return row.c;
    }

    sumByPaymentModeForMonth(monthKey: string): Array<{ paymentMode: PaymentMode; total: number; count: number }> {
        const { start, end } = getMonthDateBounds(monthKey);
        const rows = this.db
            .prepare(`
                SELECT payment_mode, COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total
                FROM expenses
                WHERE date >= ? AND date <= ?
                GROUP BY payment_mode
                ORDER BY total DESC
            `)
            .all(start, end) as Array<{ payment_mode: PaymentMode; cnt: number; total: number }>;
        return rows.map((r) => ({
            paymentMode: r.payment_mode,
            total: roundMoney(r.total),
            count: r.cnt,
        }));
    }
}
