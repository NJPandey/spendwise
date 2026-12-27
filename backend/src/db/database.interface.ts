export type DbDialect = 'sqlite' | 'libsql' | 'postgres';

export type DbDriverName = 'sqlite' | 'turso' | 'postgres';

export type DbParam = string | number | bigint | Uint8Array | null;

export interface DbQueryResult<T = Record<string, unknown>> {
    rows: T[];
    columns: string[];
    rowsAffected: number;
    lastInsertRowid: string | number | null;
}

export interface DbStatement {
    sql: string;
    args?: DbParam[];
}

/**
 * Vendor-neutral async database client interface.
 * Implement this interface to plug in Turso/libSQL, Neon/Supabase PostgreSQL,
 * Cloudflare D1, or local SQLite without changing service/domain logic.
 */
export interface DbClient {
    readonly driver: DbDriverName;
    readonly dialect: DbDialect;
    execute<T = Record<string, unknown>>(sql: string, args?: DbParam[]): Promise<DbQueryResult<T>>;
    batch(statements: DbStatement[]): Promise<DbQueryResult[]>;
    ping(): Promise<{ ok: boolean; latencyMs: number; driver: DbDriverName; dialect: DbDialect }>;
    close(): Promise<void>;
}

export interface DatabaseConnectionConfig {
    driver: DbDriverName;
    /** Local file path or `:memory:` for SQLite */
    sqlitePath?: string;
    /** `libsql://...` or `https://...` URL for Turso */
    tursoUrl?: string;
    /** Secret read-write auth token for Turso (server-side only!) */
    tursoAuthToken?: string;
    /** Optional read-only auth token for safe analytics/read replicas */
    tursoReadOnlyToken?: string;
    /** Future Postgres connection string (Neon / Supabase / RDS) */
    postgresUrl?: string;
}

export function maskSecret(secret?: string): string | null {
    if (!secret) return null;
    if (secret.length <= 8) return '****';
    return `${secret.slice(0, 4)}...${secret.slice(-4)}`;
}

export function normalizeTursoHttpUrl(url: string): string {
    const trimmed = url.trim().replace(/\/+$/, '');
    if (trimmed.startsWith('libsql://')) {
        return `https://${trimmed.slice('libsql://'.length)}`;
    }
    return trimmed;
}
