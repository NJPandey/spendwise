import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import type { AppConfig } from './config/env.js';
import { createDatabase, type AppDatabase } from './db/connection.js';
import { runMigrations } from './db/migrations.js';
import { seedDatabase } from './db/seed.js';
import { errorHandler, sendOk } from './shared/http.js';
import { UnauthorizedError } from './shared/errors.js';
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
import { AuthRepository } from './modules/auth/auth.repository.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createAuthRouter, extractSessionToken } from './modules/auth/auth.routes.js';
import { CollabService, GUEST_ACTOR } from './modules/collab/collab.service.js';
import { createCollabRouter } from './modules/collab/collab.routes.js';
import { OPENAPI_SPEC, renderSwaggerUiHtml } from './docs/openapi.js';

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

function buildWorkspace(db: AppDatabase, mode: 'live' | 'demo' | 'user'): WorkspaceBundle {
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
    const futureRouter = createFutureRouter(futureService);
    router.use('/future', futureRouter);
    router.use('/forecasts', futureRouter);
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

export interface CreateAppOptions {
    authDb?: AppDatabase | null;
    collabDb?: AppDatabase | null;
    collabDemoDb?: AppDatabase | null;
    /** When true, unauthenticated requests route to the seeded Test Data walkthrough sandbox. */
    guestDemoDefault?: boolean;
}

export interface AppContext {
    app: Express;
    db: AppDatabase;
    demoDb: AppDatabase | null;
    authDb: AppDatabase | null;
    collabDb: AppDatabase | null;
    collabDemoDb: AppDatabase | null;
    authService: AuthService | null;
    collabService: CollabService | null;
    services: WorkspaceServices;
    closeUserWorkspaces: () => void;
}

export function createApp(
    db: AppDatabase,
    config: AppConfig,
    demoDb?: AppDatabase | null,
    options: CreateAppOptions = {},
): AppContext {
    const live = buildWorkspace(db, 'live');
    let demoBundle: WorkspaceBundle | null = null;
    let demoInitialized = false;

    const ensureDemoReady = (): WorkspaceBundle => {
        if (!demoDb) return live;
        if (!demoBundle) {
            demoBundle = buildWorkspace(demoDb, 'demo');
        }
        if (!demoInitialized) {
            demoInitialized = true;
            const stats = demoBundle.services.backup.getStats();
            if (stats.expenses === 0 && stats.futureExpenses === 0 && stats.monthlyPlans === 0) {
                demoBundle.services.backup.seedDemo();
            }
        }
        return demoBundle;
    };

    // Bounded LRU cache of physically isolated SQLite databases per registered user
    const MAX_USER_WORKSPACES = 64;
    const userWorkspaces = new Map<string, WorkspaceBundle>();
    const safeUserId = (userId: string) => userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const getUserDbPath = (userId: string) =>
        config.usersDbDir === ':memory:'
            ? ':memory:'
            : path.join(config.usersDbDir, `${safeUserId(userId)}.db`);

    const evictOldestUserWorkspace = () => {
        if (userWorkspaces.size < MAX_USER_WORKSPACES) return;
        const oldestKey = userWorkspaces.keys().next().value;
        if (oldestKey === undefined) return;
        const oldestBundle = userWorkspaces.get(oldestKey);
        userWorkspaces.delete(oldestKey);
        if (oldestBundle) {
            try {
                oldestBundle.db.close();
            } catch {
                // ignore
            }
        }
    };

    const getUserWorkspace = (userId: string): WorkspaceBundle => {
        const existing = userWorkspaces.get(userId);
        if (existing) {
            // Refresh LRU recency
            userWorkspaces.delete(userId);
            userWorkspaces.set(userId, existing);
            return existing;
        }
        evictOldestUserWorkspace();
        const userDb = createDatabase(getUserDbPath(userId));
        const bundle = buildWorkspace(userDb, 'user');
        userWorkspaces.set(userId, bundle);
        return bundle;
    };

    const removeUserWorkspace = (userId: string) => {
        const existing = userWorkspaces.get(userId);
        if (existing) {
            try {
                existing.db.close();
            } catch {
                // ignore
            }
            userWorkspaces.delete(userId);
        }
        if (config.usersDbDir !== ':memory:') {
            const dbFile = getUserDbPath(userId);
            for (const suffix of ['', '-wal', '-shm']) {
                try {
                    const target = `${dbFile}${suffix}`;
                    if (fs.existsSync(target)) fs.unlinkSync(target);
                } catch {
                    // ignore
                }
            }
        }
    };

    const closeUserWorkspaces = () => {
        for (const [, bundle] of userWorkspaces) {
            try {
                bundle.db.close();
            } catch {
                // ignore
            }
        }
        userWorkspaces.clear();
    };

    let authService: AuthService | null = null;
    const authDb = options.authDb ?? null;
    if (authDb) {
        const authRepo = new AuthRepository(authDb);
        authService = new AuthService(authRepo, {
            onUserDeleted: (userId) => {
                removeUserWorkspace(userId);
            },
        });
    }

    const resolveHeaderMode = (req: Request): 'live' | 'demo' => {
        const headerVal = String(req.headers['x-spendwise-mode'] ?? '').toLowerCase();
        const queryVal = String(req.query.workspace ?? '').toLowerCase();
        return headerVal === 'demo' || queryVal === 'demo' ? 'demo' : 'live';
    };

    const app = express();
    app.disable('x-powered-by');
    if (config.trustProxy) app.set('trust proxy', 1);

    app.use(
        helmet({
            contentSecurityPolicy: {
                directives: {
                    defaultSrc: ["'self'"],
                    scriptSrc: ["'self'"],
                    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
                    imgSrc: ["'self'", 'data:', 'https:'],
                    fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
                    connectSrc: ["'self'", 'https:'],
                    objectSrc: ["'none'"],
                    baseUri: ["'self'"],
                    frameAncestors: ["'none'"],
                },
            },
        }),
    );
    app.use(compression());
    app.use(
        cors({
            origin: config.corsOrigin,
            credentials: true,
            allowedHeaders: ['Content-Type', 'Authorization', 'X-SpendWise-Mode'],
        }),
    );
    app.use(express.json({ limit: config.jsonBodyLimit }));

    const collabDb = options.collabDb ?? null;
    const collabDemoDb = options.collabDemoDb ?? null;
    const collabService = collabDb ? new CollabService(collabDb) : null;
    const collabDemoService = collabDemoDb ? new CollabService(collabDemoDb) : null;
    let collabDemoReady = false;
    const ensureCollabDemo = () => {
        if (!collabDemoService) return null;
        if (!collabDemoReady) {
            collabDemoReady = true;
            collabDemoService.seedDemo();
        }
        return collabDemoService;
    };

    // Central authentication & session management endpoints
    if (authService) {
        app.use(
            '/api/v1/auth',
            createAuthRouter(authService, {
                isProd: config.env === 'production',
                enableRateLimit: config.env !== 'test',
            }),
        );
    }

    // Resolve session once per request and prevent caching private API responses
    app.use('/api/v1', (req: Request, res: Response, next) => {
        if (req.path !== '/openapi.json') {
            res.setHeader('Cache-Control', 'private, no-store');
        }
        if (authService) {
            res.locals.sessionCtx = authService.authenticateToken(extractSessionToken(req));
        } else {
            res.locals.sessionCtx = null;
        }
        next();
    });

    // Collaborative Splitwise, Event Planner, Broadcast Notifications & Shareable Reports
    if (collabService || collabDemoService) {
        const collabRouter = createCollabRouter(
            (req) => {
                const sessionCtx = (req.res?.locals?.sessionCtx ?? null) as
                    | ReturnType<AuthService['authenticateToken']>
                    | null;
                if (sessionCtx && collabService) {
                    return {
                        service: collabService,
                        actor: {
                            email: sessionCtx.user.email,
                            name: sessionCtx.user.name,
                            isGuestDemo: false,
                        },
                    };
                }
                const demo = ensureCollabDemo();
                if (demo && options.guestDemoDefault) {
                    return { service: demo, actor: GUEST_ACTOR };
                }
                throw new UnauthorizedError('Authentication required to access collaborative workspaces');
            },
            () => {
                const list: CollabService[] = [];
                if (collabService) list.push(collabService);
                const demo = ensureCollabDemo();
                if (demo) list.push(demo);
                return list;
            },
        );
        app.use('/api/v1', collabRouter);
    }

    // Tenant routing middleware:
    // - Signed-in user => ALWAYS their private isolated SQLite DB (no demo access)
    // - Guest (not signed in) => Test Data walkthrough sandbox (when guestDemoDefault is true)
    app.use('/api/v1', (req: Request, res: Response, next) => {
        // Pass through NestJS-managed & root-level OpenAPI routes cleanly
        if (req.path === '/meta' || req.path === '/openapi.json' || req.path.startsWith('/database')) {
            return next();
        }
        if (authService) {
            const sessionCtx = (res.locals.sessionCtx ?? null) as
                | ReturnType<AuthService['authenticateToken']>
                | null;
            if (sessionCtx) {
                const userBundle = getUserWorkspace(sessionCtx.user.id);
                res.setHeader('X-SpendWise-Mode', 'user');
                return userBundle.router(req, res, next);
            }
            if (options.guestDemoDefault && demoDb) {
                const demo = ensureDemoReady();
                res.setHeader('X-SpendWise-Mode', 'guest-demo');
                return demo.router(req, res, next);
            }
        }

        const target = resolveHeaderMode(req) === 'demo' && demoDb ? ensureDemoReady() : live;
        res.setHeader('X-SpendWise-Mode', target === demoBundle ? 'demo' : 'live');
        target.router(req, res, next);
    });

    // Interactive OpenAPI 3.1 / Swagger UI Dashboard (single source of truth)
    app.get(['/api/openapi.json', '/api/v1/openapi.json'], (_req, res) => {
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.json(OPENAPI_SPEC);
    });
    app.get(['/api/docs', '/api/docs/'], (_req, res) => {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Security-Policy', "default-src 'self' https://unpkg.com; style-src 'self' 'unsafe-inline' https://unpkg.com; script-src 'self' 'unsafe-inline' https://unpkg.com; img-src 'self' data: https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none';");
        res.send(renderSwaggerUiHtml('/api/openapi.json'));
    });

    // Serve built React SPA in production when dist/ exists (works from any cwd)
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    const distCandidates = [
        path.resolve(process.cwd(), 'frontend', 'dist'),
        path.resolve(process.cwd(), '..', 'frontend', 'dist'),
        path.resolve(process.cwd(), 'dist'),
        path.resolve(moduleDir, '..', '..', 'frontend', 'dist'),
        path.resolve(moduleDir, '..', 'dist'),
        path.resolve(moduleDir, '..', '..', 'dist'),
    ];
    const distDir = distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html')));
    if (config.env === 'production' && distDir) {
        const assetsDir = path.join(distDir, 'assets');
        if (fs.existsSync(assetsDir)) {
            app.use('/assets', express.static(assetsDir, { maxAge: '1y', immutable: true }));
        }
        app.use(
            express.static(distDir, {
                index: false,
                maxAge: '1h',
                setHeaders: (res, filePath) => {
                    if (filePath.endsWith('.html')) {
                        res.setHeader('Cache-Control', 'no-cache');
                    }
                },
            }),
        );
        app.get(/^(?!\/api\/).*/, (_req, res) => {
            res.setHeader('Cache-Control', 'no-cache');
            res.sendFile(path.join(distDir, 'index.html'));
        });
    }

    app.use(errorHandler);

    return {
        app,
        db,
        demoDb: demoDb ?? null,
        authDb,
        collabDb,
        collabDemoDb,
        authService,
        collabService,
        services: live.services,
        closeUserWorkspaces,
    };
}
