import { createDatabase, type AppDatabase } from '../../src/db/connection.js';
import { createApp } from '../../src/app.js';
import type { AppConfig } from '../../src/config/env.js';

export function createTestApp(): {
    app: ReturnType<typeof createApp>['app'];
    db: AppDatabase;
    demoDb: AppDatabase;
} {
    const db = createDatabase(':memory:');
    const demoDb = createDatabase(':memory:');
    const config: AppConfig = {
        env: 'test',
        port: 0,
        dbPath: ':memory:',
        demoDbPath: ':memory:',
        corsOrigin: '*',
        trustProxy: false,
        jsonBodyLimit: '5mb',
    };
    const { app } = createApp(db, config, demoDb);
    return { app, db, demoDb };
}
