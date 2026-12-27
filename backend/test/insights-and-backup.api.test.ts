import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Insights & Backup API', () => {
    let app: ReturnType<typeof createTestApp>['app'];
    let db: AppDatabase;

    beforeEach(() => {
        const ctx = createTestApp();
        app = ctx.app;
        db = ctx.db;
    });

    afterEach(() => {
        db.close();
    });

    it('calculates real dashboard metrics, over-budget tips, and health score', async () => {
        await request(app).put('/api/v1/plans/2026-12').send({
            income: 100000,
            savingsTarget: 20000,
            budgets: {
                housing: 25000,
                dining: 5000,
                shopping: 10000,
                investments: 20000,
            },
        });

        await request(app).post('/api/v1/expenses').send({
            title: 'Rent', amount: 25000, category: 'housing', date: '2026-12-01', isFixed: true,
        });
        await request(app).post('/api/v1/expenses').send({
            title: 'Weekend Restaurants', amount: 8500, category: 'dining', date: '2026-12-06',
        });
        await request(app).post('/api/v1/expenses').send({
            title: 'Index SIP', amount: 20000, category: 'investments', date: '2026-12-05', isFixed: true,
        });

        // Previous month had higher spending
        await request(app).post('/api/v1/expenses').send({
            title: 'Nov Expense', amount: 40000, category: 'shopping', date: '2026-11-12',
        });

        const dash = await request(app).get('/api/v1/insights/dashboard?month=2026-12');
        expect(dash.status).toBe(200);
        expect(dash.body.data.income).toBe(100000);
        expect(dash.body.data.monthSpending).toBe(33500);
        expect(dash.body.data.monthSavings).toBe(20000);
        expect(dash.body.data.momChangePct).toBeCloseTo(-16.25, 1);

        const report = await request(app).get('/api/v1/insights?month=2026-12');
        expect(report.status).toBe(200);
        expect(report.body.data.healthScore).toBeGreaterThan(50);
        expect(report.body.data.trend.length).toBe(6);
        expect(dash.body.data.savingsRatePct).toBe(report.body.data.savingsRatePct);

        const overDiningTip = report.body.data.tips.find((t: { id: string }) => t.id === 'over-dining');
        expect(overDiningTip).toBeDefined();
        expect(overDiningTip.monthlySavingsPotential).toBe(3500);
        expect(overDiningTip.yearlySavingsPotential).toBe(42000);
    });

    it('exports v2 full backup, resets, restores cleanly, and supports legacy v1 imports', async () => {
        await request(app).post('/api/v1/categories').send({
            label: 'Freelance Gear', group: 'essentials', color: '#0ea5e9', icon: 'Briefcase',
        });
        await request(app).put('/api/v1/plans/2026-12').send({
            income: 95000,
            budgets: { groceries: 7000 },
        });
        await request(app).post('/api/v1/expenses').send({
            title: 'Keyboard', amount: 4500, category: 'custom_freelance_gear', date: '2026-12-03',
        });
        await request(app).post('/api/v1/recurring').send({
            title: 'Cloud Storage', amount: 130, category: 'subscriptions', dayOfMonth: 15,
        });

        const exportRes = await request(app).get('/api/v1/backup/export');
        expect(exportRes.status).toBe(200);
        const backup = exportRes.body.data;
        expect(backup.version).toBe(2);
        expect(backup.expenses.length).toBe(1);
        expect(backup.monthlyPlans.length).toBe(1);
        expect(backup.recurringItems.length).toBe(1);

        // Reset DB
        await request(app).post('/api/v1/backup/reset');
        const statsAfterReset = await request(app).get('/api/v1/backup/stats');
        expect(statsAfterReset.body.data.expenses).toBe(0);
        expect(statsAfterReset.body.data.monthlyPlans).toBe(0);

        // Restore v2 backup
        const importRes = await request(app).post('/api/v1/backup/import').send(backup);
        expect(importRes.status).toBe(200);
        expect(importRes.body.data.mode).toBe('full-v2');
        expect(importRes.body.data.importedExpenses).toBe(1);
        expect(importRes.body.data.importedPlans).toBe(1);
        expect(importRes.body.data.importedRecurring).toBe(1);

        // Legacy v1 array import keeps plans safe while mapping old category 'food' -> 'dining'
        const legacyRes = await request(app).post('/api/v1/backup/import').send([
            { title: 'Old Lunch', amount: 400, category: 'food', date: '2026-12-01' },
        ]);
        expect(legacyRes.status).toBe(200);
        expect(legacyRes.body.data.mode).toBe('legacy-v1-expenses');

        const expList = await request(app).get('/api/v1/expenses');
        expect(expList.body.data[0].category).toBe('dining');

        const planCheck = await request(app).get('/api/v1/plans/2026-12');
        expect(planCheck.body.data.income).toBe(95000);
    });

    it('supports theme setting, wallets summary, notifications, and demo seeding', async () => {
        const themeRes = await request(app).put('/api/v1/settings').send({ theme: 'light' });
        expect(themeRes.status).toBe(200);
        expect(themeRes.body.data.theme).toBe('light');

        const seedRes = await request(app).post('/api/v1/backup/seed-demo');
        expect(seedRes.status).toBe(200);
        expect(seedRes.body.data.seeded).toBe(true);
        expect(seedRes.body.data.stats.expenses).toBeGreaterThan(20);

        const walletsRes = await request(app).get('/api/v1/insights/wallets');
        expect(walletsRes.status).toBe(200);
        expect(walletsRes.body.data.length).toBe(5);
        expect(walletsRes.body.data.some((w: { spent: number }) => w.spent > 0)).toBe(true);

        const notifRes = await request(app).get('/api/v1/insights/notifications');
        expect(notifRes.status).toBe(200);
        expect(Array.isArray(notifRes.body.data)).toBe(true);

        // Regression: insight tip strings format amounts with active currency symbol
        await request(app).put('/api/v1/settings').send({ currency: 'USD' });
        const usdInsights = await request(app).get('/api/v1/insights');
        expect(JSON.stringify(usdInsights.body.data.tips)).toContain('$');
        expect(JSON.stringify(usdInsights.body.data.tips)).not.toContain('81.13%');
    });
});
