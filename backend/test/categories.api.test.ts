import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Categories API', () => {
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

    it('returns properly grouped system categories', async () => {
        const res = await request(app).get('/api/v1/categories');
        expect(res.status).toBe(200);
        expect(res.body.data.categories.length).toBeGreaterThanOrEqual(18);
        const groupIds = res.body.data.groups.map((g: { id: string }) => g.id);
        expect(groupIds).toEqual(['essentials', 'lifestyle', 'financial', 'savings', 'other']);
    });

    it('resolves legacy category IDs (food -> dining)', async () => {
        const res = await request(app).get('/api/v1/categories/food');
        expect(res.status).toBe(200);
        expect(res.body.data.id).toBe('dining');
        expect(res.body.data.group).toBe('lifestyle');
    });

    it('supports creating, updating, and deleting custom categories with reassignment', async () => {
        const createRes = await request(app).post('/api/v1/categories').send({
            label: 'Pet Care',
            group: 'lifestyle',
            color: '#f59e0b',
            icon: 'Dog',
        });
        expect(createRes.status).toBe(201);
        const catId = createRes.body.data.id;
        expect(catId).toBe('custom_pet_care');

        // Duplicate rejected
        const dupRes = await request(app).post('/api/v1/categories').send({
            label: 'Pet Care',
            group: 'lifestyle',
            color: '#f59e0b',
        });
        expect(dupRes.status).toBe(409);

        // Update
        const patchRes = await request(app).patch(`/api/v1/categories/${catId}`).send({
            label: 'Pets & Vet',
        });
        expect(patchRes.status).toBe(200);
        expect(patchRes.body.data.label).toBe('Pets & Vet');

        // Create an expense using custom category
        const expRes = await request(app).post('/api/v1/expenses').send({
            title: 'Dog Food',
            amount: 1200,
            category: catId,
            date: '2026-12-10',
        });
        expect(expRes.status).toBe(201);

        // Delete with reassign=true moves expense to others
        const delRes = await request(app).delete(`/api/v1/categories/${catId}`);
        expect(delRes.status).toBe(200);
        expect(delRes.body.data.reassignedTo).toBe('others');

        const fetchExp = await request(app).get(`/api/v1/expenses/${expRes.body.data.id}`);
        expect(fetchExp.body.data.category).toBe('others');
    });

    it('protects built-in system categories from deletion', async () => {
        const res = await request(app).delete('/api/v1/categories/housing');
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
});
