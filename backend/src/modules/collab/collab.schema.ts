import type { AppDatabase } from '../../db/connection.js';

function ensureColumn(db: AppDatabase, table: string, column: string, definition: string): void {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
}

export function initCollabSchema(db: AppDatabase): void {
    db.exec(`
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
        CREATE INDEX IF NOT EXISTS idx_shared_reports_active ON shared_reports(revoked, expires_at);
        CREATE INDEX IF NOT EXISTS idx_split_groups_creator_updated ON split_groups(created_by_email, updated_at DESC);
        CREATE INDEX IF NOT EXISTS idx_split_shares_member_status ON split_shares(member_id, verification_status);
        CREATE INDEX IF NOT EXISTS idx_events_creator_date ON events(created_by_email, event_date ASC);
        CREATE INDEX IF NOT EXISTS idx_event_guests_event_rsvp ON event_guests(event_id, rsvp_status);
        CREATE INDEX IF NOT EXISTS idx_event_tasks_event_completed ON event_tasks(event_id, completed, priority);
    `);

    // Idempotent schema upgrades for existing SQLite databases
    ensureColumn(db, 'event_budget_items', 'vendor_email', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'event_budget_items', 'vendor_address', "TEXT NOT NULL DEFAULT ''");
    ensureColumn(db, 'event_budget_items', 'advance_amount', 'REAL NOT NULL DEFAULT 0');
    ensureColumn(db, 'event_budget_items', 'advance_paid_date', 'TEXT');
    ensureColumn(db, 'event_budget_items', 'advance_mode', "TEXT NOT NULL DEFAULT 'upi'");
    ensureColumn(db, 'event_budget_items', 'due_date', 'TEXT');
    ensureColumn(db, 'event_budget_items', 'line_items_json', "TEXT NOT NULL DEFAULT '[]'");
}
