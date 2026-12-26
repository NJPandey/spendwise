import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Request, type Response } from 'express';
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
import { FutureRepository } from './modules/future/future.repository.js';
import { FutureService } from './modules/future/future.service.js';
import { createFutureRouter } from './modules/future/future.routes.js';
import { BackupService } from './modules/backup/backup.service.js';
import { createBackupRouter } from './modules/backup/backup.routes.js';

export interface WorkspaceServices {
    categories: CategoriesService;
    expenses: ExpensesService;
    recurring: RecurringService;
    plans: PlansService;
    settings: SettingsService;
    insights: InsightsService;
    future: FutureService;
    backup: BackupService;
}

interface WorkspaceBundle {
    db: AppDatabase;
    services: WorkspaceServices;
    router: express.Router;
}

function buildWorkspace(db: AppDatabase, mode: 'live' | 'demo'): WorkspaceBundle {
    runMigrations(db);
    seedDatabase(db);

    const categoriesRepo = new CategoriesRepository(db);
    const expensesRepo = new ExpensesRepository(db);
    const recurringRepo = new RecurringRepository(db);
    const plansRepo = new PlansRepository(db);
    const settingsRepo = new SettingsRepository(db);
    const futureRepo = new FutureRepository(db);

    const categoriesService = new CategoriesService(categoriesRepo);
    const expensesService = new ExpensesService(expensesRepo, categoriesService);
    const recurringService = new RecurringService(recurringRepo, categoriesService);
    const plansService = new PlansService(db, plansRepo, categoriesService, expensesRepo, recurringRepo, settingsRepo);
    const settingsService = new SettingsService(settingsRepo);
    const insightsService = new InsightsService(expensesRepo, categoriesService, plansService, recurringRepo, settingsRepo);
    const futureService = new FutureService(db, futureRepo, categoriesService, expensesRepo, recurringRepo, plansRepo, settingsRepo);
    const backupService = new BackupService(db, categoriesRepo, expensesRepo, plansRepo, recurringRepo, settingsRepo, futureRepo);

    const router = express.Router();

    router.get('/health', (_req, res) => {
        sendOk(res, {
            status: 'ok',
            mode,
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            stats: backupService.getStats(),
        });
    });

    router.use('/categories', createCategoriesRouter(categoriesService));
    router.use('/expenses', createExpensesRouter(expensesService));
    router.use('/recurring', createRecurringRouter(recurringService));
    router.use('/plans', createPlansRouter(plansService));
    router.use('/settings', createSettingsRouter(settingsService));
    router.use('/insights', createInsightsRouter(insightsService));
    router.use('/future', createFutureRouter(futureService));
    router.use('/backup', createBackupRouter(backupService));

    router.use((_req, res) => {
        res.status(404).json({
            error: {
                code: 'NOT_FOUND',
                message: 'API endpoint not found',
            },
        });
    });

    return {
        db,
        services: {
            categories: categoriesService,
            expenses: expensesService,
            recurring: recurringService,
            plans: plansService,
            settings: settingsService,
            insights: insightsService,
            future: futureService,
            backup: backupService,
        },
        router,
    };
}

export interface AppContext {
    app: Express;
    db: AppDatabase;
    demoDb: AppDatabase | null;
    services: WorkspaceServices;
}

export function createApp(db: AppDatabase, config: AppConfig, demoDb?: AppDatabase | null): AppContext {
    const live = buildWorkspace(db, 'live');
    let demoBundle: WorkspaceBundle | null = demoDb ? buildWorkspace(demoDb, 'demo') : null;
    let demoInitialized = false;

    const ensureDemoReady = (): WorkspaceBundle => {
        if (!demoBundle) return live;
        if (!demoInitialized) {
            demoInitialized = true;
            const stats = demoBundle.services.backup.getStats();
            if (stats.expenses === 0 && stats.futureExpenses === 0 && stats.monthlyPlans === 0) {
                demoBundle.services.backup.seedDemo();
            }
        }
        return demoBundle;
    };

    const resolveMode = (req: Request): 'live' | 'demo' => {
        const headerVal = String(req.headers['x-spendwise-mode'] ?? '').toLowerCase();
        const queryVal = String(req.query.workspace ?? '').toLowerCase();
        return headerVal === 'demo' || queryVal === 'demo' ? 'demo' : 'live';
    };

    const app = express();
    app.disable('x-powered-by');
    if (config.trustProxy) app.set('trust proxy', 1);

    app.use(
        helmet({
            contentSecurityPolicy: false,
        }),
    );
    app.use(compression());
    app.use(
        cors({
            origin: config.corsOrigin,
            credentials: false,
            allowedHeaders: ['Content-Type', 'X-SpendWise-Mode'],
        }),
    );
    app.use(express.json({ limit: config.jsonBodyLimit }));

    app.use('/api/v1', (req: Request, res: Response, next) => {
        const target = resolveMode(req) === 'demo' && demoBundle ? ensureDemoReady() : live;
        res.setHeader('X-SpendWise-Mode', target === demoBundle ? 'demo' : 'live');
        target.router(req, res, next);
    });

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
        demoDb: demoBundle?.db ?? null,
        services: live.services,
    };
}
