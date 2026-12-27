import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { TooManyRequestsError, UnauthorizedError } from '../../shared/errors.js';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    changePasswordSchema,
    deleteAccountSchema,
    sessionIdParamSchema,
    signinSchema,
    signupSchema,
    updateProfileSchema,
} from './auth.model.js';
import type { AuthService, AuthSessionContext } from './auth.service.js';

export const SESSION_COOKIE_NAME = 'sw_session';
const MAX_COOKIE_AGE_SEC = 30 * 24 * 60 * 60;

export function extractSessionToken(req: Request): string | null {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        if (token) return token;
    }
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
        for (const pair of cookieHeader.split(';')) {
            const idx = pair.indexOf('=');
            if (idx < 0) continue;
            const k = pair.slice(0, idx).trim();
            if (k === SESSION_COOKIE_NAME) {
                return decodeURIComponent(pair.slice(idx + 1).trim());
            }
        }
    }
    return null;
}

function setSessionCookie(res: Response, token: string, isProd: boolean) {
    const parts = [
        `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
        'Path=/',
        `Max-Age=${MAX_COOKIE_AGE_SEC}`,
        'HttpOnly',
        'SameSite=Lax',
    ];
    if (isProd) parts.push('Secure');
    res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response) {
    res.setHeader('Set-Cookie', `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_PER_IP = 30;
const RATE_LIMIT_MAX_PER_ACCOUNT = 10;
const RATE_LIMIT_MAX_KEYS = 10_000;
const RATE_LIMIT_PRUNE_INTERVAL_MS = 60 * 1000;

export function createAuthRateLimiter(
    enabled: boolean,
    options: {
        maxPerIp?: number;
        maxPerAccount?: number;
        windowMs?: number;
        maxKeys?: number;
    } = {},
) {
    const maxPerIp = options.maxPerIp ?? RATE_LIMIT_MAX_PER_IP;
    const maxPerAccount = options.maxPerAccount ?? RATE_LIMIT_MAX_PER_ACCOUNT;
    const windowMs = options.windowMs ?? RATE_LIMIT_WINDOW_MS;
    const maxKeys = options.maxKeys ?? RATE_LIMIT_MAX_KEYS;

    const ipHits = new Map<string, number[]>();
    const accountHits = new Map<string, number[]>();
    let lastPruneAt = Date.now();

    const pruneStore = (store: Map<string, number[]>, now: number) => {
        for (const [key, timestamps] of store) {
            const recent = timestamps.filter((ts) => now - ts < windowMs);
            if (recent.length === 0) {
                store.delete(key);
            } else if (recent.length !== timestamps.length) {
                store.set(key, recent);
            }
        }
        while (store.size > maxKeys) {
            const oldestKey = store.keys().next().value;
            if (oldestKey === undefined) break;
            store.delete(oldestKey);
        }
    };

    const touchKey = (store: Map<string, number[]>, key: string, maxAttempts: number, now: number): boolean => {
        const recent = (store.get(key) ?? []).filter((ts) => now - ts < windowMs);
        if (recent.length >= maxAttempts) {
            store.set(key, recent);
            return false;
        }
        recent.push(now);
        // Refresh insertion order for FIFO/LRU-style cap eviction
        store.delete(key);
        store.set(key, recent);
        if (store.size > maxKeys) {
            const oldestKey = store.keys().next().value;
            if (oldestKey !== undefined) store.delete(oldestKey);
        }
        return true;
    };

    const getAccountKey = (req: Request): string | null => {
        const rawEmail = req.body?.email;
        if (typeof rawEmail === 'string' && rawEmail.trim()) {
            return `email:${rawEmail.trim().toLowerCase()}`;
        }
        const token = extractSessionToken(req);
        if (token) {
            const digest = crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
            return `session:${digest}`;
        }
        return null;
    };

    return (req: Request, _res: Response, next: (err?: unknown) => void) => {
        if (!enabled) return next();
        const now = Date.now();
        if (now - lastPruneAt >= RATE_LIMIT_PRUNE_INTERVAL_MS || ipHits.size > maxKeys || accountHits.size > maxKeys) {
            lastPruneAt = now;
            pruneStore(ipHits, now);
            pruneStore(accountHits, now);
        }

        const ipKey = `ip:${req.ip || 'unknown'}`;
        const ipRecent = (ipHits.get(ipKey) ?? []).filter((ts) => now - ts < windowMs);
        if (ipRecent.length >= maxPerIp) {
            ipHits.set(ipKey, ipRecent);
            return next(new TooManyRequestsError('Too many authentication attempts. Please try again in a few minutes.'));
        }

        const accountKey = getAccountKey(req);
        if (accountKey) {
            const accRecent = (accountHits.get(accountKey) ?? []).filter((ts) => now - ts < windowMs);
            if (accRecent.length >= maxPerAccount) {
                accountHits.set(accountKey, accRecent);
                return next(new TooManyRequestsError('Too many authentication attempts for this account. Please try again in a few minutes.'));
            }
        }

        touchKey(ipHits, ipKey, maxPerIp, now);
        if (accountKey) {
            touchKey(accountHits, accountKey, maxPerAccount, now);
        }
        next();
    };
}

export function createAuthRouter(service: AuthService, options: { isProd: boolean; enableRateLimit: boolean }): Router {
    const router = Router();
    const limit = createAuthRateLimiter(options.enableRateLimit);

    const requireAuth = (req: Request): AuthSessionContext => {
        const ctx = service.authenticateToken(extractSessionToken(req));
        if (!ctx) throw new UnauthorizedError('Please sign in to access your account.');
        return ctx;
    };

    router.get(
        '/me',
        asyncHandler(async (req, res) => {
            const ctx = service.authenticateToken(extractSessionToken(req));
            if (!ctx) {
                return sendOk(res, { authenticated: false, user: null, sessionsCount: 0 });
            }
            const sessions = service.getSessions(ctx.user.id, ctx.sessionId);
            sendOk(res, {
                authenticated: true,
                user: ctx.user,
                sessionsCount: sessions.length,
            });
        }),
    );

    router.post(
        '/signup',
        limit,
        validate(signupSchema, 'body'),
        asyncHandler(async (req, res) => {
            const userAgent = String(req.headers['user-agent'] ?? '');
            const result = await service.signup(req.body, userAgent);
            setSessionCookie(res, result.token, options.isProd && req.secure);
            sendOk(res, { user: result.user, token: result.token, expiresAt: result.expiresAt }, 201);
        }),
    );

    router.post(
        '/signin',
        limit,
        validate(signinSchema, 'body'),
        asyncHandler(async (req, res) => {
            const userAgent = String(req.headers['user-agent'] ?? '');
            const result = await service.signin(req.body, userAgent);
            setSessionCookie(res, result.token, options.isProd && req.secure);
            sendOk(res, { user: result.user, token: result.token, expiresAt: result.expiresAt });
        }),
    );

    router.post(
        '/signout',
        asyncHandler(async (req, res) => {
            const result = service.signout(extractSessionToken(req));
            clearSessionCookie(res);
            sendOk(res, result);
        }),
    );

    router.patch(
        '/profile',
        validate(updateProfileSchema, 'body'),
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            sendOk(res, service.updateProfile(ctx.user.id, req.body));
        }),
    );

    router.post(
        '/change-password',
        limit,
        validate(changePasswordSchema, 'body'),
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            sendOk(res, await service.changePassword(ctx.user.id, ctx.sessionId, req.body));
        }),
    );

    router.get(
        '/sessions',
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            sendOk(res, service.getSessions(ctx.user.id, ctx.sessionId));
        }),
    );

    router.delete(
        '/sessions/:id',
        validate(sessionIdParamSchema, 'params'),
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.revokeSession(ctx.user.id, id));
        }),
    );

    router.post(
        '/signout-others',
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            sendOk(res, service.signoutOthers(ctx.user.id, ctx.sessionId));
        }),
    );

    router.delete(
        '/account',
        limit,
        validate(deleteAccountSchema, 'body'),
        asyncHandler(async (req, res) => {
            const ctx = requireAuth(req);
            const result = await service.deleteAccount(ctx.user.id, req.body);
            clearSessionCookie(res);
            sendOk(res, result);
        }),
    );

    return router;
}
