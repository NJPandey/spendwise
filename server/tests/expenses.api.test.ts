import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Expenses API', () => {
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

    it('performs full CRUD lifecycle and persists fields accurately', async () => {
        const createRes = await request(app).post('/api/v1/expenses').send({
            title: 'Weekly Groceries',
            amount: 2450.5,
            category: 'groceries',
            paymentMode: 'upi',
            date: '2026-12-05',
            notes: 'Fresh vegetables and rice',
        });
        expect(createRes.status).toBe(201);
        const created = createRes.body.data;
        expect(created.amount).toBe(2450.5);
        expect(created.categoryGroup).toBe('essentials');

        const getRes = await request(app).get(`/api/v1/expenses/${created.id}`);
        expect(getRes.status).toBe(200);
        expect(getRes.body.data.title).toBe('Weekly Groceries');

        const patchRes = await request(app).patch(`/api/v1/expenses/${created.id}`).send({
            amount: 2600,
            paymentMode: 'card',
        });
        expect(patchRes.status).toBe(200);
        expect(patchRes.body.data.amount).toBe(2600);
        expect(patchRes.body.data.paymentMode).toBe('card');

        const delRes = await request(app).delete(`/api/v1/expenses/${created.id}`);
        expect(delRes.status).toBe(200);

        const missingRes = await request(app).get(`/api/v1/expenses/${created.id}`);
        expect(missingRes.status).toBe(404);
    });

    it('rejects invalid input via Zod validation', async () => {
        const badAmount = await request(app).post('/api/v1/expenses').send({
            title: 'Invalid',
            amount: -100,
            category: 'groceries',
            date: '2026-12-05',
        });
        expect(badAmount.status).toBe(400);
        expect(badAmount.body.error.code).toBe('VALIDATION_ERROR');

        const badDate = await request(app).post('/api/v1/expenses').send({
            title: 'Bad Date',
            amount: 100,
            category: 'groceries',
            date: '2026-02-31',
        });
        expect(badDate.status).toBe(400);
    });

    it('supports filtering, search, sorting, pagination, and SQL totalAmount', async () => {
        const seed = [
            { title: 'Dinner Out', amount: 1500, category: 'dining', group: 'lifestyle', paymentMode: 'card', date: '2026-12-02' },
            { title: 'Monthly Rent', amount: 20000, category: 'housing', paymentMode: 'netbanking', date: '2026-12-01' },
            { title: 'Coffee', amount: 300, category: 'dining', paymentMode: 'upi', date: '2026-12-08' },
            { title: 'Old Movie', amount: 600, category: 'entertainment', paymentMode: 'upi', date: '2026-11-20' },
        ];
        for (const s of seed) {
            await request(app).post('/api/v1/expenses').send(s);
        }

        // Month + sort by amount desc + pagination
        const page1 = await request(app).get('/api/v1/expenses?month=2026-12&sortBy=amount&sortDir=desc&page=1&limit=2');
        expect(page1.status).toBe(200);
        expect(page1.body.data.length).toBe(2);
        expect(page1.body.data[0].title).toBe('Monthly Rent');
        expect(page1.body.meta.total).toBe(3);
        expect(page1.body.meta.totalPages).toBe(2);
        expect(page1.body.meta.totalAmount).toBe(21800);

        // Filter by group
        const lifestyle = await request(app).get('/api/v1/expenses?group=lifestyle&month=2026-12');
        expect(lifestyle.body.meta.total).toBe(2);
        expect(lifestyle.body.meta.totalAmount).toBe(1800);

        // Search
        const search = await request(app).get('/api/v1/expenses?search=coffee');
        expect(search.body.meta.total).toBe(1);

        // CSV export with proper headers & escaping
        const csvRes = await request(app).get('/api/v1/expenses/export/csv?month=2026-12');
        expect(csvRes.status).toBe(200);
        expect(csvRes.headers['content-type']).toContain('text/csv');
        expect(csvRes.text).toContain('Monthly Rent');
        expect(csvRes.text).not.toContain('Old Movie');

        // Regression: CSV formula injection neutralization
        await request(app).post('/api/v1/expenses').send({
            title: '=SUM(1+1)',
            amount: 50,
            category: 'others',
            date: '2026-12-10',
        });
        const safeCsv = await request(app).get('/api/v1/expenses/export/csv?month=2026-12');
        expect(safeCsv.text).toContain("'=SUM(1+1)");
    });
});
