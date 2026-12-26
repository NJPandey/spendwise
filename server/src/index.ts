import { loadConfig } from './config/env.js';
import { createDatabase } from './db/connection.js';
import { createApp } from './app.js';
import { logger } from './shared/logger.js';

const config = loadConfig();
const db = createDatabase(config.dbPath);
const { app } = createApp(db, config);

const server = app.listen(config.port, () => {
    logger.info('SpendWise API server started', {
        port: config.port,
        env: config.env,
        dbPath: config.dbPath,
    });
});

function shutdown(signal: string) {
    logger.info('Shutting down gracefully', { signal });
    server.close(() => {
        try {
            db.close();
        } catch (err) {
            logger.error('Failed to close database cleanly', {
                message: err instanceof Error ? err.message : String(err),
            });
        }
        process.exit(0);
    });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
