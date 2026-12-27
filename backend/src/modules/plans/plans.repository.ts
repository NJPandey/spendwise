import type { AppDatabase } from '../../db/connection.js';
import { roundMoney, type CategoryGroup } from '../../shared/types.js';
import type { PlannedItemDTO } from './plans.model.js';

export interface PlanHeaderRow {
    month_key: string;
    income: number;
    savings_target: number;
    notes: string;
    updated_at: string;
}

interface PlannedItemJoinedRow {
    id: string;
    month_key: string;
    title: string;
    amount: number;
    category_id: string;
    due_date: string | null;
    is_recurring: number;
    recurring_template_id: string | null;
    completed: number;
    linked_expense_id: string | null;
    notes: string;
    created_at: string;
    updated_at: string;
    category_label: string;
    category_color: string;
    category_icon: string;
    category_group: CategoryGroup;
}

const mapItem = (r: PlannedItemJoinedRow): PlannedItemDTO => ({
    id: r.id,
    monthKey: r.month_key,
    title: r.title,
    amount: roundMoney(r.amount),
    category: r.category_id,
    categoryLabel: r.category_label,
    categoryColor: r.category_color,
    categoryIcon: r.category_icon,
    categoryGroup: r.category_group,
    dueDate: r.due_date,
    isRecurring: r.is_recurring === 1,
    recurringTemplateId: r.recurring_template_id,
    completed: r.completed === 1,
    linkedExpenseId: r.linked_expense_id,
    notes: r.notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
});

export class PlansRepository {
    constructor(private readonly db: AppDatabase) {}

    getHeader(monthKey: string): PlanHeaderRow | null {
        const row = this.db
            .prepare('SELECT * FROM monthly_plans WHERE month_key = ?')
            .get(monthKey) as unknown as PlanHeaderRow | undefined;
        return row ?? null;
    }

    getHeadersForMonths(monthKeys: string[]): Map<string, PlanHeaderRow> {
        if (monthKeys.length === 0) return new Map();
        const uniqueKeys = [...new Set(monthKeys)];
        const placeholders = uniqueKeys.map(() => '?').join(', ');
        const rows = this.db
            .prepare(`SELECT * FROM monthly_plans WHERE month_key IN (${placeholders})`)
            .all(...uniqueKeys) as unknown as PlanHeaderRow[];
        return new Map(rows.map((r) => [r.month_key, r]));
    }

    countStats(): { monthlyPlans: number; plannedItems: number } {
        const plansRow = this.db.prepare('SELECT COUNT(*) AS count FROM monthly_plans').get() as { count: number };
        const itemsRow = this.db.prepare('SELECT COUNT(*) AS count FROM planned_items').get() as { count: number };
        return {
            monthlyPlans: Number(plansRow.count ?? 0),
            plannedItems: Number(itemsRow.count ?? 0),
        };
    }

    ensureHeader(monthKey: string, defaultIncome = 0, defaultSavingsTarget = 0): PlanHeaderRow {
        const existing = this.getHeader(monthKey);
        if (existing) return existing;
        const now = new Date().toISOString();
        this.db
            .prepare(`
                INSERT OR IGNORE INTO monthly_plans (month_key, income, savings_target, notes, updated_at)
                VALUES (?, ?, ?, '', ?)
            `)
            .run(monthKey, roundMoney(defaultIncome), roundMoney(defaultSavingsTarget), now);
        return this.getHeader(monthKey)!;
    }

    upsertHeader(monthKey: string, income: number, savingsTarget: number, notes: string): PlanHeaderRow {
        const now = new Date().toISOString();
        this.db
            .prepare(`
                INSERT INTO monthly_plans (month_key, income, savings_target, notes, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(month_key) DO UPDATE SET
                    income = excluded.income,
                    savings_target = excluded.savings_target,
                    notes = excluded.notes,
                    updated_at = excluded.updated_at
            `)
            .run(monthKey, roundMoney(income), roundMoney(savingsTarget), notes, now);
        return this.getHeader(monthKey)!;
    }

    getBudgets(monthKey: string): Map<string, number> {
        const rows = this.db
            .prepare('SELECT category_id, amount FROM category_budgets WHERE month_key = ?')
            .all(monthKey) as Array<{ category_id: string; amount: number }>;
        return new Map(rows.map((r) => [r.category_id, roundMoney(r.amount)]));
    }

    setBudgets(monthKey: string, budgets: Record<string, number>): void {
        const upsert = this.db.prepare(`
            INSERT INTO category_budgets (month_key, category_id, amount)
            VALUES (?, ?, ?)
            ON CONFLICT(month_key, category_id) DO UPDATE SET amount = excluded.amount
        `);
        const del = this.db.prepare('DELETE FROM category_budgets WHERE month_key = ? AND category_id = ?');

        this.db.transaction(() => {
            for (const [categoryId, amount] of Object.entries(budgets)) {
                if (amount <= 0) {
                    del.run(monthKey, categoryId);
                } else {
                    upsert.run(monthKey, categoryId, roundMoney(amount));
                }
            }
        });
    }

    replaceAllBudgets(monthKey: string, budgets: Record<string, number>): void {
        this.db.transaction(() => {
            this.db.prepare('DELETE FROM category_budgets WHERE month_key = ?').run(monthKey);
            this.setBudgets(monthKey, budgets);
        });
    }

    getPlannedItems(monthKey: string): PlannedItemDTO[] {
        const rows = this.db
            .prepare(`
                SELECT p.*, c.label AS category_label, c.color AS category_color,
                       c.icon AS category_icon, c.grp AS category_group
                FROM planned_items p
                INNER JOIN categories c ON c.id = p.category_id
                WHERE p.month_key = ?
                ORDER BY p.completed ASC, COALESCE(p.due_date, '9999-12-31') ASC, p.created_at ASC
            `)
            .all(monthKey) as unknown as PlannedItemJoinedRow[];
        return rows.map(mapItem);
    }

    getPlannedItemById(monthKey: string, itemId: string): PlannedItemDTO | null {
        const row = this.db
            .prepare(`
                SELECT p.*, c.label AS category_label, c.color AS category_color,
                       c.icon AS category_icon, c.grp AS category_group
                FROM planned_items p
                INNER JOIN categories c ON c.id = p.category_id
                WHERE p.month_key = ? AND p.id = ?
            `)
            .get(monthKey, itemId) as unknown as PlannedItemJoinedRow | undefined;
        return row ? mapItem(row) : null;
    }

    hasTemplateInMonth(monthKey: string, templateId: string): boolean {
        const row = this.db
            .prepare('SELECT 1 FROM planned_items WHERE month_key = ? AND recurring_template_id = ? LIMIT 1')
            .get(monthKey, templateId);
        return Boolean(row);
    }

    insertPlannedItem(item: {
        id: string;
        monthKey: string;
        title: string;
        amount: number;
        categoryId: string;
        dueDate: string | null;
        isRecurring: boolean;
        recurringTemplateId: string | null;
        completed: boolean;
        linkedExpenseId: string | null;
        notes: string;
    }): PlannedItemDTO {
        const now = new Date().toISOString();
        this.db
            .prepare(`
                INSERT INTO planned_items (
                    id, month_key, title, amount, category_id, due_date, is_recurring,
                    recurring_template_id, completed, linked_expense_id, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                item.id,
                item.monthKey,
                item.title,
                roundMoney(item.amount),
                item.categoryId,
                item.dueDate,
                item.isRecurring ? 1 : 0,
                item.recurringTemplateId,
                item.completed ? 1 : 0,
                item.linkedExpenseId,
                item.notes,
                now,
                now,
            );
        return this.getPlannedItemById(item.monthKey, item.id)!;
    }

    updatePlannedItem(
        monthKey: string,
        itemId: string,
        updates: Partial<{
            title: string;
            amount: number;
            categoryId: string;
            dueDate: string | null;
            isRecurring: boolean;
            completed: boolean;
            linkedExpenseId: string | null;
            notes: string;
        }>,
    ): PlannedItemDTO | null {
        const existing = this.getPlannedItemById(monthKey, itemId);
        if (!existing) return null;
        const now = new Date().toISOString();
        this.db
            .prepare(`
                UPDATE planned_items
                SET title = ?, amount = ?, category_id = ?, due_date = ?, is_recurring = ?,
                    completed = ?, linked_expense_id = ?, notes = ?, updated_at = ?
                WHERE month_key = ? AND id = ?
            `)
            .run(
                updates.title ?? existing.title,
                roundMoney(updates.amount ?? existing.amount),
                updates.categoryId ?? existing.category,
                updates.dueDate !== undefined ? updates.dueDate : existing.dueDate,
                (updates.isRecurring ?? existing.isRecurring) ? 1 : 0,
                (updates.completed ?? existing.completed) ? 1 : 0,
                updates.linkedExpenseId !== undefined ? updates.linkedExpenseId : existing.linkedExpenseId,
                updates.notes ?? existing.notes,
                now,
                monthKey,
                itemId,
            );
        return this.getPlannedItemById(monthKey, itemId);
    }

    deletePlannedItem(monthKey: string, itemId: string): boolean {
        const res = this.db
            .prepare('DELETE FROM planned_items WHERE month_key = ? AND id = ?')
            .run(monthKey, itemId);
        return Number(res.changes) > 0;
    }

    findAllPlansRaw() {
        const headers = this.db.prepare('SELECT * FROM monthly_plans ORDER BY month_key ASC').all() as unknown as PlanHeaderRow[];
        const budgets = this.db.prepare('SELECT month_key, category_id, amount FROM category_budgets').all() as Array<{
            month_key: string;
            category_id: string;
            amount: number;
        }>;
        const items = this.db.prepare('SELECT * FROM planned_items ORDER BY month_key ASC, created_at ASC').all() as Array<{
            id: string;
            month_key: string;
            title: string;
            amount: number;
            category_id: string;
            due_date: string | null;
            is_recurring: number;
            recurring_template_id: string | null;
            completed: number;
            linked_expense_id: string | null;
            notes: string;
            created_at: string;
            updated_at: string;
        }>;

        return { headers, budgets, items };
    }
}
