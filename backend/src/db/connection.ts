import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type AppDatabase = DatabaseSync & {
    transaction<T>(fn: () => T): T;
};

export function createDatabase(dbPath: string): AppDatabase {
    if (dbPath !== ':memory:') {
        const dir = path.dirname(dbPath);
        fs.mkdirSync(dir, { recursive: true });
    }

    const raw = new DatabaseSync(dbPath) as AppDatabase;

    // Performance, durability & integrity pragmas
    raw.exec('PRAGMA foreign_keys = ON;');
    raw.exec('PRAGMA busy_timeout = 5000;');
    if (dbPath !== ':memory:') {
        raw.exec('PRAGMA journal_mode = WAL;');
        raw.exec('PRAGMA synchronous = NORMAL;');
        raw.exec('PRAGMA temp_store = MEMORY;');
        raw.exec('PRAGMA cache_size = -16000;'); // ~16MB cache
    }

    // Simple re-entrant-safe transaction helper using SAVEPOINTs
    let txDepth = 0;
    raw.transaction = function transaction<T>(fn: () => T): T {
        const savepoint = `sp_${txDepth}`;
        if (txDepth === 0) {
            raw.exec('BEGIN IMMEDIATE;');
        } else {
            raw.exec(`SAVEPOINT ${savepoint};`);
        }
        txDepth++;
        try {
            const result = fn();
            txDepth--;
            if (txDepth === 0) {
                raw.exec('COMMIT;');
            } else {
                raw.exec(`RELEASE SAVEPOINT ${savepoint};`);
            }
            return result;
        } catch (err) {
            txDepth--;
            if (txDepth === 0) {
                raw.exec('ROLLBACK;');
            } else {
                raw.exec(`ROLLBACK TO SAVEPOINT ${savepoint};`);
                raw.exec(`RELEASE SAVEPOINT ${savepoint};`);
            }
            throw err;
        }
    };

    return raw;
}
