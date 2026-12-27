import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Future Plan, Bulk Import & Live/Demo Workspace Isolation', () => {
    let app: ReturnType<typeof createTestApp>['app'];
    let db: AppDatabase;
    let demoDb: AppDatabase;

    beforeEach(() => {
        const ctx = createTestApp();
        app = ctx.app;
        db = ctx.db;
        demoDb = ctx.demoDb;
    });

    afterEach(() => {
        db.close();
        demoDb.close();
    });

    it('keeps Live workspace empty by default and strictly isolated from Demo sandbox', async () => {
        const liveInitial = await request(app).get('/api/v1/expenses');
        expect(liveInitial.status).toBe(200);
        expect(liveInitial.headers['x-spendwise-mode']).toBe('live');
        expect(liveInitial.body.data).toHaveLength(0);

        // First call with demo header auto-seeds Demo workspace only
        const demoInitial = await request(app)
            .get('/api/v1/expenses')
            .set('X-SpendWise-Mode', 'demo');
        expect(demoInitial.status).toBe(200);
        expect(demoInitial.headers['x-spendwise-mode']).toBe('demo');
        expect(demoInitial.body.data.length).toBeGreaterThan(20);

        const demoFuture = await request(app)
            .get('/api/v1/future')
            .set('X-SpendWise-Mode', 'demo');
        expect(demoFuture.body.data.length).toBeGreaterThanOrEqual(8);

        // Add a real expense in Live mode
        const addLive = await request(app)
            .post('/api/v1/expenses')
            .set('X-SpendWise-Mode', 'live')
            .send({
                title: 'My Real Rent',
                amount: 18000,
                category: 'housing',
                date: '2026-12-01',
                paymentMode: 'netbanking',
                isFixed: true,
            });
        expect(addLive.status).toBe(201);

        // Reset Demo workspace — Live must stay untouched
        await request(app).post('/api/v1/backup/reset').set('X-SpendWise-Mode', 'demo');

        const liveCheck = await request(app).get('/api/v1/expenses').set('X-SpendWise-Mode', 'live');
        expect(liveCheck.body.data).toHaveLength(1);
        expect(liveCheck.body.data[0].title).toBe('My Real Rent');

        const demoCheck = await request(app).get('/api/v1/expenses').set('X-SpendWise-Mode', 'demo');
        expect(demoCheck.body.data).toHaveLength(0);
    });

    it('supports full Future Plan lifecycle, forecasts, convert-to-expense, unlink on delete, and copy-to-budget', async () => {
        await request(app).put('/api/v1/settings').send({ defaultMonthlyIncome: 100000 });
        await request(app).post('/api/v1/recurring').send({
            title: 'Apartment Rent', amount: 25000, category: 'housing', dayOfMonth: 1, paymentMode: 'netbanking',
        });

        const createRes = await request(app).post('/api/v1/future').send({
            title: 'Annual Health Insurance',
            amount: 15000,
            category: 'insurance',
            horizon: 'month',
            plannedDate: '2027-01-15',
            priority: 'essential',
            paymentMode: 'card',
            isRecurring: true,
            notes: 'Yearly renewal',
        });
        expect(createRes.status).toBe(201);
        const fid = createRes.body.data.id as string;

        const forecastRes = await request(app).get('/api/v1/future/forecast');
        expect(forecastRes.status).toBe(200);
        expect(forecastRes.body.data.days).toHaveLength(14);
        expect(forecastRes.body.data.weeks).toHaveLength(8);
        expect(forecastRes.body.data.months).toHaveLength(12);
        expect(forecastRes.body.data.years.length).toBeGreaterThanOrEqual(2);
        expect(forecastRes.body.data.summary.totalPlanned).toBe(15000);
        expect(forecastRes.body.data.summary.monthlyRecurringTotal).toBe(25000);

        // Copy future month items to Budget (and verify deduplication & default savingsTarget)
        const copy1 = await request(app).post('/api/v1/future/copy-to-budget').send({ monthKey: '2027-01' });
        expect(copy1.status).toBe(200);
        expect(copy1.body.data.addedCount).toBe(1);
        const copiedPlan = await request(app).get('/api/v1/plans/2027-01');
        expect(copiedPlan.body.data.savingsTarget).toBe(20000);

        const copy2 = await request(app).post('/api/v1/future/copy-to-budget').send({ monthKey: '2027-01' });
        expect(copy2.body.data.addedCount).toBe(0);
        expect(copy2.body.data.skippedCount).toBe(1);

        // Convert to actual expense
        const conv = await request(app).post(`/api/v1/future/${fid}/convert`).send({ paymentMode: 'netbanking' });
        expect(conv.status).toBe(201);
        expect(conv.body.data.futureItem.status).toBe('completed');
        const expenseId = conv.body.data.expense.id as string;

        // Deleting the linked expense resets future item back to planned
        await request(app).delete(`/api/v1/expenses/${expenseId}`);
        const reloaded = await request(app).get(`/api/v1/future/${fid}`);
        expect(reloaded.body.data.status).toBe('planned');
        expect(reloaded.body.data.linkedExpenseId).toBeNull();

        // Update and delete
        const upd = await request(app).patch(`/api/v1/future/${fid}`).send({ amount: 16500 });
        expect(upd.body.data.amount).toBe(16500);

        const del = await request(app).delete(`/api/v1/future/${fid}`);
        expect(del.status).toBe(200);
    });

    it('bulk imports Excel-converted expenses atomically with duplicate detection', async () => {
        const res1 = await request(app).post('/api/v1/expenses/import/bulk').send({
            skipDuplicates: true,
            items: [
                { title: 'Swiggy Dinner', amount: 450, category: 'dining', paymentMode: 'upi', date: '2026-12-10' },
                { title: 'Uber Office', amount: 320, category: 'transport', paymentMode: 'wallet', date: '2026-12-11' },
                { title: 'Swiggy Dinner', amount: 450, category: 'dining', paymentMode: 'upi', date: '2026-12-10' },
            ],
        });
        expect(res1.status).toBe(201);
        expect(res1.body.data.imported).toBe(2);
        expect(res1.body.data.skippedDuplicates).toBe(1);

        // Re-importing same batch skips all existing records
        const res2 = await request(app).post('/api/v1/expenses/import/bulk').send({
            skipDuplicates: true,
            items: [
                { title: 'swiggy dinner', amount: 450, category: 'dining', paymentMode: 'upi', date: '2026-12-10' },
            ],
        });
        expect(res2.body.data.imported).toBe(0);
        expect(res2.body.data.skippedDuplicates).toBe(1);

        // Date range filter (from / to) works cleanly for filtered Excel export
        const range = await request(app).get('/api/v1/expenses?from=2026-12-11&to=2026-12-31');
        expect(range.body.data).toHaveLength(1);
        expect(range.body.data[0].title).toBe('Uber Office');
    });
});
