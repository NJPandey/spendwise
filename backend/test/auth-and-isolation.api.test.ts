import express from 'express';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../src/db/connection.js';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config/env.js';
import { createAuthRateLimiter } from '../src/modules/auth/auth.routes.js';
import { errorHandler } from '../src/shared/http.js';

function createMultiTenantTestApp() {
    const db = createDatabase(':memory:');
    const demoDb = createDatabase(':memory:');
    const authDb = createDatabase(':memory:');
    const config: AppConfig = {
        env: 'test',
        port: 0,
        dbPath: ':memory:',
        demoDbPath: ':memory:',
        authDbPath: ':memory:',
        usersDbDir: ':memory:',
        corsOrigin: '*',
        trustProxy: false,
        jsonBodyLimit: '5mb',
    };
    const ctx = createApp(db, config, demoDb, {
        authDb,
        guestDemoDefault: true,
    });
    return { ...ctx, db, demoDb, authDb };
}

describe('Multi-User Auth & Database Isolation', () => {
    let app: ReturnType<typeof createMultiTenantTestApp>['app'];
    let db: AppDatabase;
    let demoDb: AppDatabase;
    let authDb: AppDatabase;
    let closeUserWorkspaces: () => void;

    beforeEach(() => {
        const ctx = createMultiTenantTestApp();
        app = ctx.app;
        db = ctx.db;
        demoDb = ctx.demoDb;
        authDb = ctx.authDb;
        closeUserWorkspaces = ctx.closeUserWorkspaces;
    });

    afterEach(() => {
        closeUserWorkspaces();
        db.close();
        demoDb.close();
        authDb.close();
    });

    it('serves Test Walkthrough to guests by default and returns authenticated=false on /auth/me', async () => {
        const me = await request(app).get('/api/v1/auth/me');
        expect(me.status).toBe(200);
        expect(me.body.data.authenticated).toBe(false);
        expect(me.body.data.user).toBeNull();

        const guestExp = await request(app).get('/api/v1/expenses');
        expect(guestExp.status).toBe(200);
        expect(guestExp.headers['x-spendwise-mode']).toBe('guest-demo');
        expect(guestExp.body.data.length).toBeGreaterThan(20);
    });

    it('isolates User A and User B completely with empty real workspaces and blocks demo header bypass', async () => {
        const aliceSignup = await request(app).post('/api/v1/auth/signup').send({
            name: 'Alice Wonder',
            email: 'alice@example.com',
            password: 'StrongPassword123!',
        });
        expect(aliceSignup.status).toBe(201);
        const aliceToken = aliceSignup.body.data.token as string;
        expect(aliceSignup.body.data.user.password_hash).toBeUndefined();

        // Duplicate email rejected
        const dup = await request(app).post('/api/v1/auth/signup').send({
            name: 'Alice Clone',
            email: 'ALICE@example.com',
            password: 'AnotherPassword123!',
        });
        expect(dup.status).toBe(409);

        // Signed-in Alice starts 100% empty even if client sends X-SpendWise-Mode: demo
        const aliceEmpty = await request(app)
            .get('/api/v1/expenses')
            .set('Authorization', `Bearer ${aliceToken}`)
            .set('X-SpendWise-Mode', 'demo');
        expect(aliceEmpty.status).toBe(200);
        expect(aliceEmpty.headers['x-spendwise-mode']).toBe('user');
        expect(aliceEmpty.body.data).toHaveLength(0);

        const aliceCreate = await request(app)
            .post('/api/v1/expenses')
            .set('Authorization', `Bearer ${aliceToken}`)
            .send({
                title: 'Alice Secret Rent',
                amount: 22000,
                category: 'housing',
                date: '2026-12-01',
                paymentMode: 'netbanking',
            });
        expect(aliceCreate.status).toBe(201);
        const aliceExpId = aliceCreate.body.data.id as string;

        // Bob signs up independently
        const bobSignup = await request(app).post('/api/v1/auth/signup').send({
            name: 'Bob Builder',
            email: 'bob@example.com',
            password: 'BobPassword456!',
        });
        expect(bobSignup.status).toBe(201);
        const bobToken = bobSignup.body.data.token as string;

        // Bob starts completely empty and cannot see or delete Alice's expense
        const bobList = await request(app)
            .get('/api/v1/expenses')
            .set('Authorization', `Bearer ${bobToken}`);
        expect(bobList.body.data).toHaveLength(0);

        const bobDeleteAlice = await request(app)
            .delete(`/api/v1/expenses/${aliceExpId}`)
            .set('Authorization', `Bearer ${bobToken}`);
        expect(bobDeleteAlice.status).toBe(404);

        // Bob creates his own record
        await request(app)
            .post('/api/v1/expenses')
            .set('Authorization', `Bearer ${bobToken}`)
            .send({
                title: 'Bob Private Gym',
                amount: 1500,
                category: 'personal_care',
                date: '2026-12-05',
                paymentMode: 'upi',
            });

        // Verify Alice only sees Alice's data and Bob only sees Bob's data
        const aliceCheck = await request(app).get('/api/v1/expenses').set('Authorization', `Bearer ${aliceToken}`);
        expect(aliceCheck.body.data).toHaveLength(1);
        expect(aliceCheck.body.data[0].title).toBe('Alice Secret Rent');

        const bobCheck = await request(app).get('/api/v1/expenses').set('Authorization', `Bearer ${bobToken}`);
        expect(bobCheck.body.data).toHaveLength(1);
        expect(bobCheck.body.data[0].title).toBe('Bob Private Gym');
    });

    it('supports signin, password change revoking other sessions, and account deletion', async () => {
        const s1 = await request(app).post('/api/v1/auth/signup').send({
            name: 'Charlie',
            email: 'charlie@example.com',
            password: 'OldPassword123!',
        });
        const token1 = s1.body.data.token as string;

        const badLogin = await request(app).post('/api/v1/auth/signin').send({
            email: 'charlie@example.com',
            password: 'WrongPassword!',
        });
        expect(badLogin.status).toBe(401);

        const s2 = await request(app).post('/api/v1/auth/signin').send({
            email: 'charlie@example.com',
            password: 'OldPassword123!',
        });
        expect(s2.status).toBe(200);
        const token2 = s2.body.data.token as string;

        // Change password using session 2 — session 1 must be revoked
        const pwRes = await request(app)
            .post('/api/v1/auth/change-password')
            .set('Authorization', `Bearer ${token2}`)
            .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword456!' });
        expect(pwRes.status).toBe(200);
        expect(pwRes.body.data.revokedOtherSessions).toBe(1);

        const oldMe = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token1}`);
        expect(oldMe.body.data.authenticated).toBe(false);

        const newMe = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token2}`);
        expect(newMe.body.data.authenticated).toBe(true);

        // Delete account with wrong password fails
        const badDel = await request(app)
            .delete('/api/v1/auth/account')
            .set('Authorization', `Bearer ${token2}`)
            .send({ password: 'WrongPassword' });
        expect(badDel.status).toBe(401);

        // Delete account with right password succeeds
        const goodDel = await request(app)
            .delete('/api/v1/auth/account')
            .set('Authorization', `Bearer ${token2}`)
            .send({ password: 'NewPassword456!' });
        expect(goodDel.status).toBe(200);

        const afterDel = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token2}`);
        expect(afterDel.body.data.authenticated).toBe(false);
    });

    it('enforces per-account and per-IP auth rate limits and bounds stored keys', async () => {
        const limiterApp = express();
        limiterApp.use(express.json());
        const limit = createAuthRateLimiter(true, {
            maxPerIp: 5,
            maxPerAccount: 3,
            windowMs: 60_000,
            maxKeys: 2,
        });
        limiterApp.post('/signin', limit, (_req, res) => res.json({ ok: true }));
        limiterApp.post('/change-password', limit, (_req, res) => res.json({ ok: true }));
        limiterApp.delete('/account', limit, (_req, res) => res.json({ ok: true }));
        limiterApp.use(errorHandler);

        // Per-account limit: 3 allowed, 4th returns 429
        for (let i = 0; i < 3; i++) {
            await request(limiterApp).post('/signin').send({ email: 'victim@example.com' }).expect(200);
        }
        await request(limiterApp).post('/signin').send({ email: 'victim@example.com' }).expect(429);

        // Per-IP limit catches password spraying across rotating emails (3 used above + 2 more = 5, 6th returns 429)
        await request(limiterApp).post('/signin').send({ email: 'other1@example.com' }).expect(200);
        await request(limiterApp).post('/signin').send({ email: 'other2@example.com' }).expect(200);
        await request(limiterApp).post('/signin').send({ email: 'other3@example.com' }).expect(429);

        // Per-session account key also rate limits /change-password and DELETE /account
        const sessionLimiterApp = express();
        sessionLimiterApp.use(express.json());
        const sessionLimit = createAuthRateLimiter(true, { maxPerIp: 20, maxPerAccount: 2, windowMs: 60_000 });
        sessionLimiterApp.post('/change-password', sessionLimit, (_req, res) => res.json({ ok: true }));
        sessionLimiterApp.delete('/account', sessionLimit, (_req, res) => res.json({ ok: true }));
        sessionLimiterApp.use(errorHandler);

        const authHeader = 'Bearer tok_1234567890abcdef';
        await request(sessionLimiterApp).post('/change-password').set('Authorization', authHeader).send({}).expect(200);
        await request(sessionLimiterApp).delete('/account').set('Authorization', authHeader).send({}).expect(200);
        await request(sessionLimiterApp).post('/change-password').set('Authorization', authHeader).send({}).expect(429);
    });
});
