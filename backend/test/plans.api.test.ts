import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Monthly Plans & Recurring API', () => {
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

    it('creates auto-plan (50/30/20) and tracks actual spend vs budget', async () => {
        const autoRes = await request(app).post('/api/v1/plans/2026-12/auto-plan').send({
            income: 100000,
            needsRatio: 0.5,
            wantsRatio: 0.3,
            savingsRatio: 0.2,
        });
        expect(autoRes.status).toBe(200);
        expect(autoRes.body.data.income).toBe(100000);
        expect(autoRes.body.data.savingsTarget).toBe(20000);
        expect(autoRes.body.data.totals.plannedAll).toBeGreaterThan(90000);

        // Log an expense against dining
        await request(app).post('/api/v1/expenses').send({
            title: 'Team Dinner',
            amount: 5000,
            category: 'dining',
            date: '2026-12-05',
        });

        const planRes = await request(app).get('/api/v1/plans/2026-12');
        const dining = planRes.body.data.categoryBudgets.find(
            (b: { categoryId: string }) => b.categoryId === 'dining',
        );
        expect(dining.actual).toBe(5000);
        expect(dining.planned).toBeGreaterThan(0);
    });

    it('atomically marks planned item paid and links a logged expense without double logging', async () => {
        const itemRes = await request(app).post('/api/v1/plans/2026-12/items').send({
            title: 'Apartment Rent',
            amount: 18000,
            category: 'housing',
            dueDate: '2026-12-01',
            isRecurring: true,
        });
        expect(itemRes.status).toBe(201);
        const itemId = itemRes.body.data.id;

        const paidRes = await request(app).post(`/api/v1/plans/2026-12/items/${itemId}/mark-paid`).send({
            logExpense: true,
            paymentMode: 'netbanking',
        });
        expect(paidRes.status).toBe(200);
        expect(paidRes.body.data.item.completed).toBe(true);
        expect(paidRes.body.data.expense).not.toBeNull();
        expect(paidRes.body.data.item.linkedExpenseId).toBe(paidRes.body.data.expense.id);

        // Calling mark-paid again must not duplicate the expense
        const paidAgain = await request(app).post(`/api/v1/plans/2026-12/items/${itemId}/mark-paid`).send({
            logExpense: true,
        });
        expect(paidAgain.body.data.expense).toBeNull();

        const listRes = await request(app).get('/api/v1/expenses?month=2026-12');
        expect(listRes.body.meta.total).toBe(1);

        // Regression: deleting the linked expense must reset the planned bill cleanly
        const expenseId = paidRes.body.data.expense.id;
        const delExp = await request(app).delete(`/api/v1/expenses/${expenseId}`);
        expect(delExp.status).toBe(200);

        const planAfterDel = await request(app).get('/api/v1/plans/2026-12');
        const resetBill = planAfterDel.body.data.plannedItems.find((i: { id: string }) => i.id === itemId);
        expect(resetBill.completed).toBe(false);
        expect(resetBill.linkedExpenseId).toBeNull();
    });

    it('applies recurring templates idempotently and copies previous month plan', async () => {
        await request(app).post('/api/v1/recurring').send({
            title: 'Fiber Internet',
            amount: 999,
            category: 'utilities',
            dayOfMonth: 5,
            paymentMode: 'upi',
        });
        await request(app).post('/api/v1/recurring').send({
            title: 'Index Fund SIP',
            amount: 10000,
            category: 'investments',
            dayOfMonth: 31, // tests February clamping!
            paymentMode: 'netbanking',
        });

        const apply1 = await request(app).post('/api/v1/plans/2026-02/apply-recurring');
        expect(apply1.status).toBe(200);
        expect(apply1.body.data.addedCount).toBe(2);
        const sip = apply1.body.data.plan.plannedItems.find((i: { title: string }) => i.title === 'Index Fund SIP');
        expect(sip.dueDate).toBe('2026-02-28');

        // Re-applying in same month adds 0 duplicates
        const apply2 = await request(app).post('/api/v1/plans/2026-02/apply-recurring');
        expect(apply2.body.data.addedCount).toBe(0);

        // Copy Feb plan into March
        await request(app).put('/api/v1/plans/2026-02').send({
            income: 80000,
            budgets: { groceries: 6000, utilities: 3000 },
        });
        const copyRes = await request(app).post('/api/v1/plans/2026-03/copy-previous');
        expect(copyRes.status).toBe(200);
        expect(copyRes.body.data.income).toBe(80000);
        expect(copyRes.body.data.plannedItems.length).toBe(2);
    });

    it('deduplicates manual recurring planned items when copy-previous is called twice', async () => {
        await request(app).post('/api/v1/plans/2026-04/items').send({
            title: 'Society Maintenance',
            amount: 3500,
            category: 'housing',
            dueDate: '2026-04-10',
            isRecurring: true,
        });

        const firstCopy = await request(app).post('/api/v1/plans/2026-05/copy-previous');
        expect(firstCopy.status).toBe(200);
        expect(firstCopy.body.data.plannedItems).toHaveLength(1);

        const secondCopy = await request(app).post('/api/v1/plans/2026-05/copy-previous');
        expect(secondCopy.status).toBe(200);
        expect(secondCopy.body.data.plannedItems).toHaveLength(1);
    });
});
