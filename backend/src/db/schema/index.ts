import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SPENDWISE_SCHEMA_TABLES = [
    { group: 'core', name: 'schema_migrations', description: 'Applied DDL migration versions' },
    { group: 'workspace', name: 'categories', description: 'Default and custom spending categories' },
    { group: 'workspace', name: 'expenses', description: 'Recorded daily expenses with category & payment metadata' },
    { group: 'workspace', name: 'monthly_plans', description: 'Monthly income & savings target envelopes' },
    { group: 'workspace', name: 'category_budgets', description: 'Per-category monthly budget allocations' },
    { group: 'workspace', name: 'planned_items', description: 'Monthly checklist / bill commitments' },
    { group: 'workspace', name: 'recurring_items', description: 'Recurring monthly bill templates' },
    { group: 'workspace', name: 'future_expenses', description: 'Day/week/month/year Forecast expenses' },
    { group: 'workspace', name: 'settings', description: 'Workspace preferences (key/value)' },
    { group: 'auth', name: 'users', description: 'Registered accounts (scrypt password hashes)' },
    { group: 'auth', name: 'sessions', description: 'Active hashed session tokens' },
    { group: 'collab', name: 'split_groups', description: 'Splitwise groups (trip, room, event, family)' },
    { group: 'collab', name: 'split_members', description: 'Members belonging to a split group' },
    { group: 'collab', name: 'split_expenses', description: 'Shared expenses recorded inside a split group' },
    { group: 'collab', name: 'split_shares', description: 'Per-member owed share & verification status' },
    { group: 'collab', name: 'split_settlements', description: 'Settled payments between group members' },
    { group: 'collab', name: 'events', description: 'Event planner master records' },
    { group: 'collab', name: 'event_members', description: 'Collaborators on an event' },
    { group: 'collab', name: 'event_budget_items', description: 'Event vendor items, advances & line-item breakdowns' },
    { group: 'collab', name: 'event_guests', description: 'Event guest list & RSVP status' },
    { group: 'collab', name: 'event_tasks', description: 'Event preparation checklist tasks' },
    { group: 'collab', name: 'broadcast_notifications', description: 'In-app broadcast alerts for collaborators' },
    { group: 'collab', name: 'shared_reports', description: 'Tokenized shareable read-only report snapshots' },
] as const;

export function getTursoSchemaPath(): string {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const fallback = path.join(dir, 'turso-schema.sql');
    const candidates = [
        fallback,
        path.resolve(dir, '..', '..', '..', 'src', 'db', 'schema', 'turso-schema.sql'),
        path.resolve(process.cwd(), 'src', 'db', 'schema', 'turso-schema.sql'),
        path.resolve(process.cwd(), 'backend', 'src', 'db', 'schema', 'turso-schema.sql'),
    ];
    return candidates.find((p) => fs.existsSync(p)) ?? fallback;
}

let cachedTursoSchemaSql: string | null = null;

export function loadTursoSchemaSql(): string {
    if (cachedTursoSchemaSql === null) {
        cachedTursoSchemaSql = fs.readFileSync(getTursoSchemaPath(), 'utf8');
    }
    return cachedTursoSchemaSql;
}
