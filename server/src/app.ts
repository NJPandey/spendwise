import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import type { AppConfig } from './config/env.js';
import type { AppDatabase } from './db/connection.js';
import { runMigrations } from './db/migrations.js';
import { seedDatabase } from './db/seed.js';
import { errorHandler, sendOk } from './shared/http.js';
import { CategoriesRepository } from './modules/categories/categories.repository.js';
import { CategoriesService } from './modules/categories/categories.service.js';
import { createCategoriesRouter } from './modules/categories/categories.routes.js';
import { ExpensesRepository } from './modules/expenses/expenses.repository.js';
import { ExpensesService } from './modules/expenses/expenses.service.js';
import { createExpensesRouter } from './modules/expenses/expenses.routes.js';
import { RecurringRepository } from './modules/recurring/recurring.repository.js';
import { RecurringService } from './modules/recurring/recurring.service.js';
import { createRecurringRouter } from './modules/recurring/recurring.routes.js';
import { PlansRepository } from './modules/plans/plans.repository.js';
import { PlansService } from './modules/plans/plans.service.js';
import { createPlansRouter } from './modules/plans/plans.routes.js';
import { SettingsRepository } from './modules/settings/settings.repository.js';
import { SettingsService } from './modules/settings/settings.service.js';
import { createSettingsRouter } from './modules/settings/settings.routes.js';
import { InsightsService } from './modules/insights/insights.service.js';
import { createInsightsRouter } from './modules/insights/insights.routes.js';
import { BackupService } from './modules/backup/backup.service.js';
import { createBackupRouter } from './modules/backup/backup.routes.js';

export interface AppContext {
    app: Express;
    db: AppDatabase;
    services: {
        categories: CategoriesService;
        expenses: ExpensesService;
        recurring: RecurringService;
        plans: PlansService;
        settings: SettingsService;
        insights: InsightsService;
        backup: BackupService;
    };
}

export function createApp(db: AppDatabase, config: AppConfig): AppContext {
    runMigrations(db);
    seedDatabase(db);

    // Wire modular monolith dependencies explicitly (no hidden globals)
    const categoriesRepo = new CategoriesRepository(db);
    const expensesRepo = new ExpensesRepository(db);
    const recurringRepo = new RecurringRepository(db);
    const plansRepo = new PlansRepository(db);
    const settingsRepo = new SettingsRepository(db);

    const categoriesService = new CategoriesService(categoriesRepo);
    const expensesService = new ExpensesService(expensesRepo, categoriesService);
    const recurringService = new RecurringService(recurringRepo, categoriesService);
    const plansService = new PlansService(db, plansRepo, categoriesService, expensesRepo, recurringRepo, settingsRepo);
    const settingsService = new SettingsService(settingsRepo);
    const insightsService = new InsightsService(expensesRepo, categoriesService, plansService, recurringRepo, settingsRepo);
    const backupService = new BackupService(db, categoriesRepo, expensesRepo, plansRepo, recurringRepo, settingsRepo);

    const app = express();
    app.disable('x-powered-by');
    if (config.trustProxy) app.set('trust proxy', 1);

    app.use(
        helmet({
            contentSecurityPolicy: false, // Allows Vite/Recharts inline styles cleanly in self-hosted SPA
        }),
    );
    app.use(compression());
    app.use(
        cors({
            origin: config.corsOrigin,
            credentials: false,
        }),
    );
    app.use(express.json({ limit: config.jsonBodyLimit }));

    // Versioned API router
    const api = express.Router();

    api.get('/health', (_req, res) => {
        sendOk(res, {
            status: 'ok',
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            stats: backupService.getStats(),
        });
    });

    api.use('/categories', createCategoriesRouter(categoriesService));
    api.use('/expenses', createExpensesRouter(expensesService));
    api.use('/recurring', createRecurringRouter(recurringService));
    api.use('/plans', createPlansRouter(plansService));
    api.use('/settings', createSettingsRouter(settingsService));
    api.use('/insights', createInsightsRouter(insightsService));
    api.use('/backup', createBackupRouter(backupService));

    api.use((_req, res) => {
        res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'API endpoint not found',
            },
        });
    });

    app.use('/api/v1', api);

    // Serve built React SPA in production when dist/ exists (works from any cwd)
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    const distCandidates = [
        path.resolve(process.cwd(), 'dist'),
        path.resolve(moduleDir, '..', 'dist'),
        path.resolve(moduleDir, '..', '..', 'dist'),
    ];
    const distDir = distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
    if (config.env === 'production' && distDir) {
        app.use(express.static(distDir, { maxAge: '1h' }));
        app.get(/^(?!\/api\/).*/, (_req, res) => {
            res.sendFile(path.join(distDir, 'index.html'));
        });
    }

    app.use(errorHandler);

    return {
        app,
        db,
        services: {
            categories: categoriesService,
            expenses: expensesService,
            recurring: recurringService,
            plans: plansService,
            settings: settingsService,
            insights: insightsService,
            backup: backupService,
        },
    };
}
