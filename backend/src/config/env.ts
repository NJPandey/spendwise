import path from 'node:path';
import type { DatabaseConnectionConfig, DbDriverName } from '../db/database.interface.js';

export interface AppConfig {
    env: 'development' | 'production' | 'test';
    port: number;
    dbPath: string;
    demoDbPath: string;
    authDbPath: string;
    collabDbPath: string;
    collabDemoDbPath: string;
    usersDbDir: string;
    database: DatabaseConnectionConfig;
    corsOrigin: string | string[];
    trustProxy: boolean;
    jsonBodyLimit: string;
}

const parseEnv = (): AppConfig['env'] => {
    const raw = process.env.NODE_ENV;
    if (raw === 'production' || raw === 'test') return raw;
    return 'development';
};

const parseDriver = (): DbDriverName => {
    const raw = (process.env.DB_DRIVER ?? 'sqlite').toLowerCase().trim();
    if (raw === 'turso' || raw === 'libsql') return 'turso';
    if (raw === 'postgres' || raw === 'postgresql' || raw === 'neon' || raw === 'supabase') return 'postgres';
    return 'sqlite';
};

export function loadConfig(): AppConfig {
    const env = parseEnv();
    const rawPort = Number(process.env.PORT ?? 4000);
    const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 4000;
    const defaultDbPath = path.resolve(process.cwd(), 'data', 'spendwise.db');
    const dbPath = process.env.DB_PATH ?? defaultDbPath;
    const demoDbPath =
        process.env.DEMO_DB_PATH ??
        (dbPath === ':memory:'
            ? ':memory:'
            : path.join(path.dirname(dbPath), `${path.basename(dbPath, path.extname(dbPath))}-demo.db`));
    const authDbPath =
        process.env.AUTH_DB_PATH ??
        (dbPath === ':memory:'
            ? ':memory:'
            : path.join(path.dirname(dbPath), `${path.basename(dbPath, path.extname(dbPath))}-auth.db`));
    const collabDbPath =
        process.env.COLLAB_DB_PATH ??
        (dbPath === ':memory:'
            ? ':memory:'
            : path.join(path.dirname(dbPath), `${path.basename(dbPath, path.extname(dbPath))}-collab.db`));
    const collabDemoDbPath =
        process.env.COLLAB_DEMO_DB_PATH ??
        (dbPath === ':memory:'
            ? ':memory:'
            : path.join(path.dirname(dbPath), `${path.basename(dbPath, path.extname(dbPath))}-collab-demo.db`));
    const usersDbDir =
        process.env.USERS_DB_DIR ??
        (dbPath === ':memory:' ? ':memory:' : path.join(path.dirname(dbPath), 'users'));
    const rawOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173,http://127.0.0.1:5173';
    const corsOrigin = rawOrigin.includes(',')
        ? rawOrigin.split(',').map((s) => s.trim()).filter(Boolean)
        : rawOrigin;

    const database: DatabaseConnectionConfig = {
        driver: parseDriver(),
        sqlitePath: dbPath,
        tursoUrl: process.env.TURSO_DATABASE_URL,
        tursoAuthToken: process.env.TURSO_AUTH_TOKEN,
        tursoReadOnlyToken: process.env.TURSO_AUTH_TOKEN_RO,
        postgresUrl: process.env.DATABASE_URL,
    };

    return {
        env,
        port,
        dbPath,
        demoDbPath,
        authDbPath,
        collabDbPath,
        collabDemoDbPath,
        usersDbDir,
        database,
        corsOrigin,
        trustProxy: process.env.TRUST_PROXY === 'true',
        jsonBodyLimit: process.env.JSON_BODY_LIMIT ?? '5mb',
    };
}
