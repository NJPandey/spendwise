import { loadConfig } from './config/env.js';
import { createDatabase } from './db/connection.js';
import { createApp } from './app.js';
import { logger } from './shared/logger.js';

const config = loadConfig();
const db = createDatabase(config.dbPath);
const demoDb = createDatabase(config.demoDbPath);
const authDb = createDatabase(config.authDbPath);
const { app, closeUserWorkspaces } = createApp(db, config, demoDb, {
    authDb,
    guestDemoDefault: true,
});

const server = app.listen(config.port, () => {
    logger.info('SpendWise API server started', {
        port: config.port,
        env: config.env,
        dbPath: config.dbPath,
        demoDbPath: config.demoDbPath,
        authDbPath: config.authDbPath,
        usersDbDir: config.usersDbDir,
    });
});

function shutdown(signal: string) {
    logger.info('Shutting down gracefully', { signal });
    server.close(() => {
        closeUserWorkspaces();
        for (const handle of [db, demoDb, authDb]) {
            try {
                handle.close();
            } catch (err) {
                logger.error('Failed to close database cleanly', {
                    message: err instanceof Error ? err.message : String(err),
                });
            }
        }
        process.exit(0);
    });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
