import type { AppDatabase } from '../../db/connection.js';
import type { CategoryGroup } from '../../shared/types.js';
import type { CategoryDTO } from './categories.model.js';

interface CategoryRow {
    id: string;
    label: string;
    grp: CategoryGroup;
    color: string;
    icon: string;
    default_share: number;
    is_fixed: number;
    is_system: number;
    sort_order: number;
    created_at: string;
}

const mapRow = (r: CategoryRow): CategoryDTO => ({
    id: r.id,
    label: r.label,
    group: r.grp,
    color: r.color,
    icon: r.icon,
    defaultShare: r.default_share,
    isFixed: r.is_fixed === 1,
    isSystem: r.is_system === 1,
    sortOrder: r.sort_order,
    createdAt: r.created_at,
});

export class CategoriesRepository {
    constructor(private readonly db: AppDatabase) {}

    findAll(): CategoryDTO[] {
        const rows = this.db
            .prepare('SELECT * FROM categories ORDER BY sort_order ASC, label ASC')
            .all() as unknown as CategoryRow[];
        return rows.map(mapRow);
    }

    findById(id: string): CategoryDTO | null {
        const row = this.db
            .prepare('SELECT * FROM categories WHERE id = ?')
            .get(id) as unknown as CategoryRow | undefined;
        return row ? mapRow(row) : null;
    }

    create(cat: CategoryDTO): CategoryDTO {
        this.db
            .prepare(`
                INSERT INTO categories (id, label, grp, color, icon, default_share, is_fixed, is_system, sort_order, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                cat.id,
                cat.label,
                cat.group,
                cat.color,
                cat.icon,
                cat.defaultShare,
                cat.isFixed ? 1 : 0,
                cat.isSystem ? 1 : 0,
                cat.sortOrder,
                cat.createdAt,
            );
        return cat;
    }

    update(id: string, updates: Partial<Pick<CategoryDTO, 'label' | 'group' | 'color' | 'icon' | 'isFixed'>>): CategoryDTO {
        const existing = this.findById(id);
        if (!existing) {
            throw new Error(`Category ${id} not found`);
        }
        const merged: CategoryDTO = {
            ...existing,
            label: updates.label ?? existing.label,
            group: updates.group ?? existing.group,
            color: updates.color ?? existing.color,
            icon: updates.icon ?? existing.icon,
            isFixed: updates.isFixed ?? existing.isFixed,
        };
        this.db
            .prepare(`
                UPDATE categories
                SET label = ?, grp = ?, color = ?, icon = ?, is_fixed = ?
                WHERE id = ?
            `)
            .run(merged.label, merged.group, merged.color, merged.icon, merged.isFixed ? 1 : 0, id);
        return merged;
    }

    countUsage(id: string): number {
        const exp = this.db.prepare('SELECT COUNT(*) as c FROM expenses WHERE category_id = ?').get(id) as { c: number };
        const bud = this.db.prepare('SELECT COUNT(*) as c FROM category_budgets WHERE category_id = ?').get(id) as { c: number };
        const plan = this.db.prepare('SELECT COUNT(*) as c FROM planned_items WHERE category_id = ?').get(id) as { c: number };
        const rec = this.db.prepare('SELECT COUNT(*) as c FROM recurring_items WHERE category_id = ?').get(id) as { c: number };
        return exp.c + bud.c + plan.c + rec.c;
    }

    delete(id: string): void {
        this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    }

    reassignAndDelete(id: string, fallbackId = 'others'): void {
        this.db.transaction(() => {
            this.db.prepare('UPDATE expenses SET category_id = ? WHERE category_id = ?').run(fallbackId, id);
            this.db.prepare('UPDATE planned_items SET category_id = ? WHERE category_id = ?').run(fallbackId, id);
            this.db.prepare('UPDATE recurring_items SET category_id = ? WHERE category_id = ?').run(fallbackId, id);
            this.db.prepare('DELETE FROM category_budgets WHERE category_id = ?').run(id);
            this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
        });
    }
}
