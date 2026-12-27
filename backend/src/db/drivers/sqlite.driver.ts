import type { AppDatabase } from '../connection.js';
import type { DbClient, DbParam, DbQueryResult, DbStatement } from '../database.interface.js';

/**
 * Local SQLite driver wrapping Node's built-in `node:sqlite` (`AppDatabase`).
 * Used for offline-first local development, unit/integration tests, and single-node deployments.
 */
export class SqliteDriver implements DbClient {
    readonly driver = 'sqlite' as const;
    readonly dialect = 'sqlite' as const;

    constructor(
        private readonly db: AppDatabase,
        private readonly ownsHandle = false,
    ) {}

    async execute<T = Record<string, unknown>>(sql: string, args: DbParam[] = []): Promise<DbQueryResult<T>> {
        const trimmed = sql.trim();
        const isRead = /^(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(trimmed);
        const stmt = this.db.prepare(sql);

        if (isRead) {
            const rows = stmt.all(...(args as never[])) as T[];
            const columns = rows.length > 0 && typeof rows[0] === 'object' && rows[0] !== null
                ? Object.keys(rows[0] as object)
                : [];
            return {
                rows,
                columns,
                rowsAffected: 0,
                lastInsertRowid: null,
            };
        }

        const result = stmt.run(...(args as never[]));
        return {
            rows: [],
            columns: [],
            rowsAffected: Number(result.changes ?? 0),
            lastInsertRowid: result.lastInsertRowid !== undefined ? String(result.lastInsertRowid) : null,
        };
    }

    async batch(statements: DbStatement[]): Promise<DbQueryResult[]> {
        return this.db.transaction(() => {
            const results: DbQueryResult[] = [];
            for (const item of statements) {
                const trimmed = item.sql.trim();
                const isRead = /^(SELECT|PRAGMA|WITH|EXPLAIN)\b/i.test(trimmed);
                const stmt = this.db.prepare(item.sql);
                const args = item.args ?? [];

                if (isRead) {
                    const rows = stmt.all(...(args as never[])) as Record<string, unknown>[];
                    const firstRow = rows[0];
                    results.push({
                        rows,
                        columns: firstRow ? Object.keys(firstRow) : [],
                        rowsAffected: 0,
                        lastInsertRowid: null,
                    });
                } else {
                    const res = stmt.run(...(args as never[]));
                    results.push({
                        rows: [],
                        columns: [],
                        rowsAffected: Number(res.changes ?? 0),
                        lastInsertRowid: res.lastInsertRowid !== undefined ? String(res.lastInsertRowid) : null,
                    });
                }
            }
            return results;
        });
    }

    async ping() {
        const start = Date.now();
        await this.execute('SELECT 1 AS ok');
        return {
            ok: true,
            latencyMs: Date.now() - start,
            driver: this.driver,
            dialect: this.dialect,
        };
    }

    async close(): Promise<void> {
        if (this.ownsHandle) {
            this.db.close();
        }
    }
}
