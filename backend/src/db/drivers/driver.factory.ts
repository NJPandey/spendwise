import { createDatabase } from '../connection.js';
import type { DatabaseConnectionConfig, DbClient } from '../database.interface.js';
import { SqliteDriver } from './sqlite.driver.js';
import { TursoHttpDriver } from './turso.driver.js';

/**
 * Factory creating the configured database driver.
 * Swap databases across environments by setting DB_DRIVER=sqlite|turso|postgres.
 */
export function createDatabaseDriver(config: DatabaseConnectionConfig): DbClient {
    if (config.driver === 'turso') {
        if (!config.tursoUrl || !config.tursoAuthToken) {
            throw new Error(
                'DB_DRIVER=turso requires both TURSO_DATABASE_URL and TURSO_AUTH_TOKEN environment variables.',
            );
        }
        return new TursoHttpDriver({
            url: config.tursoUrl,
            authToken: config.tursoAuthToken,
        });
    }

    if (config.driver === 'postgres') {
        throw new Error(
            'DB_DRIVER=postgres is reserved for future Neon/Supabase migration. Implement PostgresDriver (DbClient) in backend/src/db/drivers/postgres.driver.ts and register it here.',
        );
    }

    const dbPath = config.sqlitePath ?? ':memory:';
    return new SqliteDriver(createDatabase(dbPath), true);
}
