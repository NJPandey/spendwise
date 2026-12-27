-- SpendWise Complete Turso (libSQL / SQLite) Schema
-- Idempotent DDL covering Personal Workspace, Auth/Sessions, Splitwise, Event Planner,
-- Broadcast Notifications, and Shareable Reports.
--
-- Apply to Turso with:
--   turso db shell spendwise < backend/src/db/schema/turso-schema.sql

PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------------
-- 1. Schema version tracking
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- 2. Personal Finance Workspace (multi-tenant via workspace_id = 'default' or user.id)
-- ---------------------------------------------------------------------------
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
CREATE INDEX IF NOT EXISTS idx_expenses_date_created ON expenses(date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_category_date ON expenses(category_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_payment_mode ON expenses(payment_mode);
CREATE INDEX IF NOT EXISTS idx_expenses_planned_item ON expenses(planned_item_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date_amount ON expenses(date DESC, amount DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_fixed_date ON expenses(is_fixed, date DESC);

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
CREATE INDEX IF NOT EXISTS idx_planned_items_linked ON planned_items(linked_expense_id);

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
CREATE INDEX IF NOT EXISTS idx_recurring_active_day ON recurring_items(is_active, day_of_month);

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
CREATE INDEX IF NOT EXISTS idx_future_expenses_status_date ON future_expenses(status, planned_date ASC);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- 3. Authentication & Sessions (passwords stored strictly as scrypt hashes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

-- ---------------------------------------------------------------------------
-- 4. Collaborative Splitwise, Event Planner, Notifications & Shared Reports
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS split_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'trip' CHECK (type IN ('trip', 'room', 'event', 'family', 'office', 'other')),
    currency TEXT NOT NULL DEFAULT 'INR',
    description TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#0D9488',
    created_by_email TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    linked_event_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS split_members (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL,
    FOREIGN KEY (group_id) REFERENCES split_groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_split_members_group ON split_members(group_id);
CREATE INDEX IF NOT EXISTS idx_split_members_email ON split_members(email);

CREATE TABLE IF NOT EXISTS split_expenses (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    title TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    category TEXT NOT NULL DEFAULT 'others',
    paid_by_member_id TEXT NOT NULL,
    split_method TEXT NOT NULL DEFAULT 'equal' CHECK (split_method IN ('equal', 'exact', 'percent', 'shares')),
    date TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_by_email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (group_id) REFERENCES split_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (paid_by_member_id) REFERENCES split_members(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_split_expenses_group_date ON split_expenses(group_id, date DESC);

CREATE TABLE IF NOT EXISTS split_shares (
    id TEXT PRIMARY KEY,
    expense_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount >= 0),
    share_value REAL NOT NULL DEFAULT 1,
    verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'disputed')),
    verification_note TEXT NOT NULL DEFAULT '',
    verified_at TEXT,
    FOREIGN KEY (expense_id) REFERENCES split_expenses(id) ON DELETE CASCADE,
    FOREIGN KEY (member_id) REFERENCES split_members(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_split_shares_expense ON split_shares(expense_id);

CREATE TABLE IF NOT EXISTS split_settlements (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    from_member_id TEXT NOT NULL,
    to_member_id TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    date TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'upi',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'verified')),
    created_by_email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (group_id) REFERENCES split_groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_split_settlements_group ON split_settlements(group_id);

CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'birthday' CHECK (type IN ('wedding', 'birthday', 'ceremonial', 'kitty_party', 'anniversary', 'housewarming', 'baby_shower', 'custom')),
    event_date TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    guest_target INTEGER NOT NULL DEFAULT 20,
    budget_total REAL NOT NULL DEFAULT 0 CHECK (budget_total >= 0),
    currency TEXT NOT NULL DEFAULT 'INR',
    description TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#2563EB',
    status TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'active', 'completed', 'cancelled')),
    linked_split_group_id TEXT,
    created_by_email TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_members (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'collaborator',
    created_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_members_event ON event_members(event_id);
CREATE INDEX IF NOT EXISTS idx_event_members_email ON event_members(email);

CREATE TABLE IF NOT EXISTS event_budget_items (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    planned_amount REAL NOT NULL DEFAULT 0 CHECK (planned_amount >= 0),
    actual_amount REAL NOT NULL DEFAULT 0 CHECK (actual_amount >= 0),
    vendor_name TEXT NOT NULL DEFAULT '',
    vendor_phone TEXT NOT NULL DEFAULT '',
    vendor_email TEXT NOT NULL DEFAULT '',
    vendor_address TEXT NOT NULL DEFAULT '',
    advance_amount REAL NOT NULL DEFAULT 0 CHECK (advance_amount >= 0),
    advance_paid_date TEXT,
    advance_mode TEXT NOT NULL DEFAULT 'upi',
    due_date TEXT,
    line_items_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'booked', 'deposit_paid', 'paid')),
    assigned_to TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_budget_event ON event_budget_items(event_id);

CREATE TABLE IF NOT EXISTS event_guests (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    group_tag TEXT NOT NULL DEFAULT 'Family',
    plus_ones INTEGER NOT NULL DEFAULT 0 CHECK (plus_ones >= 0),
    rsvp_status TEXT NOT NULL DEFAULT 'invited' CHECK (rsvp_status IN ('invited', 'confirmed', 'maybe', 'declined')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_guests_event ON event_guests(event_id);

CREATE TABLE IF NOT EXISTS event_tasks (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    title TEXT NOT NULL,
    due_date TEXT,
    assigned_to TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('high', 'normal', 'low')),
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_event_tasks_event ON event_tasks(event_id);

CREATE TABLE IF NOT EXISTS broadcast_notifications (
    id TEXT PRIMARY KEY,
    recipient_email TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warning', 'danger', 'success')),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT NOT NULL DEFAULT 'split',
    entity_id TEXT NOT NULL DEFAULT '',
    action_path TEXT NOT NULL DEFAULT '/',
    action_label TEXT NOT NULL DEFAULT 'View',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_broadcast_notif_recipient ON broadcast_notifications(recipient_email, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS shared_reports (
    token TEXT PRIMARY KEY,
    report_type TEXT NOT NULL CHECK (report_type IN ('monthly_expense', 'event_plan', 'split_settlement')),
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT '',
    created_by_email TEXT NOT NULL,
    created_by_name TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    views_count INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT,
    revoked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shared_reports_creator ON shared_reports(created_by_email, created_at DESC);
