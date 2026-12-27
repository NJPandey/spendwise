import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createTestApp } from './helpers/testApp.js';
import type { AppDatabase } from '../src/db/connection.js';

describe('Recurring Templates API', () => {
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

    it('supports full CRUD lifecycle (POST, GET, PATCH, DELETE) and activeOnly filtering', async () => {
        const listEmpty = await request(app).get('/api/v1/recurring');
        expect(listEmpty.status).toBe(200);
        expect(listEmpty.body.data).toEqual([]);

        // Create active recurring template
        const createActive = await request(app).post('/api/v1/recurring').send({
            title: 'Apartment Rent',
            amount: 22000,
            category: 'housing',
            dayOfMonth: 1,
            paymentMode: 'netbanking',
            notes: 'Monthly lease',
            isActive: true,
        });
        expect(createActive.status).toBe(201);
        const activeId = createActive.body.data.id as string;
        expect(createActive.body.data.title).toBe('Apartment Rent');
        expect(createActive.body.data.amount).toBe(22000);
        expect(createActive.body.data.isActive).toBe(true);

        // Create inactive recurring template
        const createInactive = await request(app).post('/api/v1/recurring').send({
            title: 'Old Gym Membership',
            amount: 1500,
            category: 'personal_care',
            dayOfMonth: 10,
            paymentMode: 'card',
            isActive: false,
        });
        expect(createInactive.status).toBe(201);
        const inactiveId = createInactive.body.data.id as string;
        expect(createInactive.body.data.isActive).toBe(false);

        // GET all returns both
        const listAll = await request(app).get('/api/v1/recurring');
        expect(listAll.status).toBe(200);
        expect(listAll.body.data).toHaveLength(2);

        // GET ?activeOnly=true returns only active
        const listActive = await request(app).get('/api/v1/recurring?activeOnly=true');
        expect(listActive.status).toBe(200);
        expect(listActive.body.data).toHaveLength(1);
        expect(listActive.body.data[0].id).toBe(activeId);

        // PATCH updates fields and toggles isActive
        const patchRes = await request(app).patch(`/api/v1/recurring/${activeId}`).send({
            amount: 23500,
            dayOfMonth: 5,
            isActive: false,
        });
        expect(patchRes.status).toBe(200);
        expect(patchRes.body.data.amount).toBe(23500);
        expect(patchRes.body.data.dayOfMonth).toBe(5);
        expect(patchRes.body.data.isActive).toBe(false);

        const listActiveAfterPatch = await request(app).get('/api/v1/recurring?activeOnly=true');
        expect(listActiveAfterPatch.status).toBe(200);
        expect(listActiveAfterPatch.body.data).toHaveLength(0);

        // DELETE removes template
        const delRes = await request(app).delete(`/api/v1/recurring/${inactiveId}`);
        expect(delRes.status).toBe(200);
        expect(delRes.body.data.deletedId).toBe(inactiveId);

        const listAfterDelete = await request(app).get('/api/v1/recurring');
        expect(listAfterDelete.body.data).toHaveLength(1);
        expect(listAfterDelete.body.data[0].id).toBe(activeId);
    });

    it('rejects invalid payloads with 400 validation errors', async () => {
        const missingTitle = await request(app).post('/api/v1/recurring').send({
            amount: 500,
            category: 'utilities',
        });
        expect(missingTitle.status).toBe(400);

        const negativeAmount = await request(app).post('/api/v1/recurring').send({
            title: 'Bad Bill',
            amount: -100,
            category: 'utilities',
        });
        expect(negativeAmount.status).toBe(400);

        const badDay = await request(app).post('/api/v1/recurring').send({
            title: 'Invalid Day',
            amount: 200,
            category: 'utilities',
            dayOfMonth: 35,
        });
        expect(badDay.status).toBe(400);

        const badPatchDay = await request(app).patch('/api/v1/recurring/some-id').send({
            dayOfMonth: 0,
        });
        expect(badPatchDay.status).toBe(400);
    });

    it('returns 404 when updating or deleting a non-existent recurring template', async () => {
        const patchMissing = await request(app)
            .patch('/api/v1/recurring/non-existent-id')
            .send({ amount: 999 });
        expect(patchMissing.status).toBe(404);

        const deleteMissing = await request(app).delete('/api/v1/recurring/non-existent-id');
        expect(deleteMissing.status).toBe(404);
    });
});
