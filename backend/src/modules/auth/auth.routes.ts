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

function createAuthRateLimiter(enabled: boolean, maxAttempts = 25, windowMs = 15 * 60 * 1000) {
    const hits = new Map<string, number[]>();
    return (req: Request, _res: Response, next: (err?: unknown) => void) => {
        if (!enabled) return next();
        const key = `${req.ip || 'unknown'}:${String(req.body?.email ?? '').toLowerCase()}`;
        const now = Date.now();
        const recent = (hits.get(key) ?? []).filter((ts) => now - ts < windowMs);
        if (recent.length >= maxAttempts) {
            return next(new TooManyRequestsError('Too many authentication attempts. Please try again in a few minutes.'));
        }
        recent.push(now);
        hits.set(key, recent);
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
