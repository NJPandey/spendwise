import type { AppDatabase } from './connection.js';

interface Migration {
    version: number;
    name: string;
    up: (db: AppDatabase) => void;
}

const MIGRATIONS: Migration[] = [
    {
        version: 1,
        name: 'initial_schema',
        up(db) {
            db.exec(`
                CREATE TABLE IF NOT EXISTS categories (
                    id TEXT PRIMARY KEY,
                    label TEXT NOT NULL,
                    grp TEXT NOT NULL CHECK (grp IN ('essentials', 'lifestyle', 'financial', 'savings', 'other')),
                    color TEXT NOT NULL,
                    icon TEXT NOT NULL,
                    default_share REAL NOT NULL DEFAULT 0,
                    is_fixed INTEGER NOT NULL DEFAULT 0,
                    is_system INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL DEFAULT 100,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS expenses (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    amount REAL NOT NULL CHECK (amount > 0),
                    category_id TEXT NOT NULL,
                    payment_mode TEXT NOT NULL DEFAULT 'upi',
                    date TEXT NOT NULL,
                    notes TEXT NOT NULL DEFAULT '',
                    is_fixed INTEGER NOT NULL DEFAULT 0,
                    planned_item_id TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
                );

                -- Composite indexes tuned for month rollups, filtering, and pagination
                CREATE INDEX IF NOT EXISTS idx_expenses_date_created ON expenses(date DESC, created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_expenses_category_date ON expenses(category_id, date DESC);
                CREATE INDEX IF NOT EXISTS idx_expenses_payment_mode ON expenses(payment_mode);
                CREATE INDEX IF NOT EXISTS idx_expenses_planned_item ON expenses(planned_item_id);

                CREATE TABLE IF NOT EXISTS monthly_plans (
                    month_key TEXT PRIMARY KEY,
                    income REAL NOT NULL DEFAULT 0 CHECK (income >= 0),
                    savings_target REAL NOT NULL DEFAULT 0 CHECK (savings_target >= 0),
                    notes TEXT NOT NULL DEFAULT '',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS category_budgets (
                    month_key TEXT NOT NULL,
                    category_id TEXT NOT NULL,
                    amount REAL NOT NULL DEFAULT 0 CHECK (amount >= 0),
                    PRIMARY KEY (month_key, category_id),
                    FOREIGN KEY (month_key) REFERENCES monthly_plans(month_key) ON DELETE CASCADE,
                    FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_category_budgets_month ON category_budgets(month_key);

                CREATE TABLE IF NOT EXISTS planned_items (
                    id TEXT PRIMARY KEY,
                    month_key TEXT NOT NULL,
                    title TEXT NOT NULL,
                    amount REAL NOT NULL CHECK (amount > 0),
                    category_id TEXT NOT NULL,
                    due_date TEXT,
                    is_recurring INTEGER NOT NULL DEFAULT 0,
                    recurring_template_id TEXT,
                    completed INTEGER NOT NULL DEFAULT 0,
                    linked_expense_id TEXT,
                    notes TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (month_key) REFERENCES monthly_plans(month_key) ON DELETE CASCADE,
                    FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_planned_items_month_due ON planned_items(month_key, completed, due_date);
                CREATE INDEX IF NOT EXISTS idx_planned_items_template ON planned_items(month_key, recurring_template_id);

                CREATE TABLE IF NOT EXISTS recurring_items (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    amount REAL NOT NULL CHECK (amount > 0),
                    category_id TEXT NOT NULL,
                    day_of_month INTEGER NOT NULL DEFAULT 1 CHECK (day_of_month >= 1 AND day_of_month <= 31),
                    payment_mode TEXT NOT NULL DEFAULT 'upi',
                    notes TEXT NOT NULL DEFAULT '',
                    is_active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
            `);
        },
    },
    {
        version: 2,
        name: 'future_expenses',
        up(db) {
            db.exec(`
                CREATE TABLE IF NOT EXISTS future_expenses (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    amount REAL NOT NULL CHECK (amount > 0),
                    category_id TEXT NOT NULL,
                    horizon TEXT NOT NULL CHECK (horizon IN ('day', 'week', 'month', 'year')),
                    planned_date TEXT NOT NULL,
                    end_date TEXT,
                    payment_mode TEXT NOT NULL DEFAULT 'upi',
                    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('essential', 'normal', 'optional')),
                    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'skipped')),
                    is_recurring INTEGER NOT NULL DEFAULT 0,
                    linked_expense_id TEXT,
                    notes TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (category_id) REFERENCES categories(id) ON UPDATE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_future_expenses_date ON future_expenses(planned_date ASC);
                CREATE INDEX IF NOT EXISTS idx_future_expenses_horizon_status ON future_expenses(horizon, status);
                CREATE INDEX IF NOT EXISTS idx_future_expenses_linked ON future_expenses(linked_expense_id);
            `);
        },
    },
    {
        version: 3,
        name: 'scale_indexes',
        up(db) {
            db.exec(`
                -- Composite indexes tuned for large datasets (100k+ expenses, multi-year forecasts)
                CREATE INDEX IF NOT EXISTS idx_expenses_date_amount ON expenses(date DESC, amount DESC);
                CREATE INDEX IF NOT EXISTS idx_expenses_fixed_date ON expenses(is_fixed, date DESC);
                CREATE INDEX IF NOT EXISTS idx_future_expenses_status_date ON future_expenses(status, planned_date ASC);
                CREATE INDEX IF NOT EXISTS idx_recurring_active_day ON recurring_items(is_active, day_of_month);
                CREATE INDEX IF NOT EXISTS idx_planned_items_linked ON planned_items(linked_expense_id);
            `);
        },
    },
];

export function runMigrations(db: AppDatabase): void {
    db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );
    `);

    const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>;
    const applied = new Set(appliedRows.map((r) => r.version));

    for (const migration of MIGRATIONS) {
        if (applied.has(migration.version)) continue;
        db.transaction(() => {
            migration.up(db);
            db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
                migration.version,
                migration.name,
                new Date().toISOString(),
            );
        });
    }
}
