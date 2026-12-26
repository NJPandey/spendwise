import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { loadConfig } from './config/env.js';
import { createDatabase } from './db/connection.js';
import { createApp } from './app.js';
import { createAppModule } from './app.module.js';
import { logger } from './shared/logger.js';

async function bootstrap() {
    const config = loadConfig();
    const db = createDatabase(config.dbPath);
    const demoDb = createDatabase(config.demoDbPath);
    const authDb = createDatabase(config.authDbPath);
    const collabDb = createDatabase(config.collabDbPath);
    const collabDemoDb = createDatabase(config.collabDemoDbPath);

    const { app: expressApp, closeUserWorkspaces } = createApp(db, config, demoDb, {
        authDb,
        collabDb,
        collabDemoDb,
        guestDemoDefault: true,
    });

    const moduleClass = createAppModule({
        config,
        dbs: [db, demoDb, authDb, collabDb, collabDemoDb],
        closeUserWorkspaces,
    });

    const nestApp = await NestFactory.create(moduleClass, new ExpressAdapter(expressApp), {
        logger: config.env === 'production' ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug'],
    });
    nestApp.enableShutdownHooks();

    await nestApp.listen(config.port);
    logger.info('SpendWise NestJS backend started', {
        port: config.port,
        env: config.env,
        framework: 'NestJS',
        dbPath: config.dbPath,
        demoDbPath: config.demoDbPath,
        authDbPath: config.authDbPath,
        collabDbPath: config.collabDbPath,
        usersDbDir: config.usersDbDir,
    });
}

bootstrap().catch((err) => {
    logger.error('Failed to bootstrap NestJS backend', {
        message: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
});
