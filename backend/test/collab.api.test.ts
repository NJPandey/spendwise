import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../src/db/connection.js';
import { createApp } from '../src/app.js';
import type { AppConfig } from '../src/config/env.js';
import { computeShares, simplifyDebts } from '../src/modules/collab/collab.math.js';

function createCollabTestApp() {
    const db = createDatabase(':memory:');
    const demoDb = createDatabase(':memory:');
    const authDb = createDatabase(':memory:');
    const collabDb = createDatabase(':memory:');
    const collabDemoDb = createDatabase(':memory:');
    const config: AppConfig = {
        env: 'test',
        port: 0,
        dbPath: ':memory:',
        demoDbPath: ':memory:',
        authDbPath: ':memory:',
        collabDbPath: ':memory:',
        collabDemoDbPath: ':memory:',
        usersDbDir: ':memory:',
        corsOrigin: '*',
        trustProxy: false,
        jsonBodyLimit: '5mb',
    };
    const ctx = createApp(db, config, demoDb, {
        authDb,
        collabDb,
        collabDemoDb,
        guestDemoDefault: true,
    });
    return { ...ctx, db, demoDb, authDb, collabDb, collabDemoDb };
}

describe('Splitwise Math Engine', () => {
    it('computes equal shares remainder-safely so SUM === total exactly', () => {
        const shares = computeShares(100, 'equal', [
            { memberId: 'a' },
            { memberId: 'b' },
            { memberId: 'c' },
        ]);
        expect(shares.map((s) => s.amount)).toEqual([33.34, 33.33, 33.33]);
        const sum = Math.round(shares.reduce((s, x) => s + x.amount, 0) * 100) / 100;
        expect(sum).toBe(100);
    });

    it('supports exact, percent, and shares methods', () => {
        const exact = computeShares(150, 'exact', [
            { memberId: 'a', value: 100 },
            { memberId: 'b', value: 50 },
        ]);
        expect(exact.map((s) => s.amount)).toEqual([100, 50]);

        const pct = computeShares(200, 'percent', [
            { memberId: 'a', value: 25 },
            { memberId: 'b', value: 75 },
        ]);
        expect(pct.map((s) => s.amount)).toEqual([50, 150]);

        const weighted = computeShares(300, 'shares', [
            { memberId: 'a', value: 1 },
            { memberId: 'b', value: 2 },
        ]);
        expect(weighted.map((s) => s.amount)).toEqual([100, 200]);
    });

    it('rejects negative, NaN, and non-finite allocation values in exact, percent, and shares modes', () => {
        expect(() =>
            computeShares(100, 'exact', [
                { memberId: 'a', value: 150 },
                { memberId: 'b', value: -50 },
            ]),
        ).toThrow();
        expect(() =>
            computeShares(100, 'exact', [
                { memberId: 'a', value: Number.NaN },
                { memberId: 'b', value: 100 },
            ]),
        ).toThrow();
        expect(() =>
            computeShares(100, 'percent', [
                { memberId: 'a', value: 120 },
                { memberId: 'b', value: -20 },
            ]),
        ).toThrow();
        expect(() =>
            computeShares(100, 'percent', [
                { memberId: 'a', value: Number.POSITIVE_INFINITY },
                { memberId: 'b', value: 0 },
            ]),
        ).toThrow();
        expect(() =>
            computeShares(100, 'shares', [
                { memberId: 'a', value: 2 },
                { memberId: 'b', value: -1 },
            ]),
        ).toThrow();
        expect(() =>
            computeShares(100, 'shares', [
                { memberId: 'a', value: Number.NaN },
                { memberId: 'b', value: 1 },
            ]),
        ).toThrow();
    });

    it('minimizes transfers across multiple friends via simplifyDebts', () => {
        const transfers = simplifyDebts([
            { personKey: 'a', name: 'Alice', email: 'a@x.com', paid: 100, owed: 40, settledIn: 0, settledOut: 0, net: 60 },
            { personKey: 'b', name: 'Bob', email: 'b@x.com', paid: 20, owed: 40, settledIn: 0, settledOut: 0, net: -20 },
            { personKey: 'c', name: 'Cara', email: 'c@x.com', paid: 0, owed: 40, settledIn: 0, settledOut: 0, net: -40 },
        ]);
        expect(transfers).toHaveLength(2);
        expect(transfers[0]).toMatchObject({ fromName: 'Cara', toName: 'Alice', amount: 40 });
        expect(transfers[1]).toMatchObject({ fromName: 'Bob', toName: 'Alice', amount: 20 });
    });
});

describe('Collab API: Splitwise Sync, Event Planner & Shareable Reports', () => {
    let app: ReturnType<typeof createCollabTestApp>['app'];
    let db: AppDatabase;
    let demoDb: AppDatabase;
    let authDb: AppDatabase;
    let collabDb: AppDatabase;
    let collabDemoDb: AppDatabase;
    let closeUserWorkspaces: () => void;

    beforeEach(() => {
        const ctx = createCollabTestApp();
        app = ctx.app;
        db = ctx.db;
        demoDb = ctx.demoDb;
        authDb = ctx.authDb;
        collabDb = ctx.collabDb;
        collabDemoDb = ctx.collabDemoDb;
        closeUserWorkspaces = ctx.closeUserWorkspaces;
    });

    afterEach(() => {
        closeUserWorkspaces();
        collabDemoDb.close();
        collabDb.close();
        authDb.close();
        demoDb.close();
        db.close();
    });

    it('syncs Splitwise groups, broadcasts notifications, verifies shares, and computes multi-group settlements', async () => {
        const alice = request.agent(app);
        const bob = request.agent(app);

        await alice.post('/api/v1/auth/signup').send({ name: 'Alice', email: 'alice@test.com', password: 'Password123!' }).expect(201);
        await bob.post('/api/v1/auth/signup').send({ name: 'Bob', email: 'bob@test.com', password: 'Password123!' }).expect(201);

        // Alice creates Goa Trip inviting Bob
        const g1Res = await alice
            .post('/api/v1/splits/groups')
            .send({
                name: 'Goa Trip',
                type: 'trip',
                members: [{ name: 'Bob', email: 'bob@test.com' }],
            })
            .expect(201);
        const g1 = g1Res.body.data;
        expect(g1.members).toHaveLength(2);

        const aliceMember = g1.members.find((m: { email: string }) => m.email === 'alice@test.com');
        const bobMember = g1.members.find((m: { email: string }) => m.email === 'bob@test.com');

        // Alice adds 1000 dinner split equally
        const expRes = await alice
            .post(`/api/v1/splits/groups/${g1.id}/expenses`)
            .send({
                title: 'Beach Dinner',
                amount: 1000,
                paidByMemberId: aliceMember.id,
                splitMethod: 'equal',
                date: '2026-12-26',
                allocations: [{ memberId: aliceMember.id }, { memberId: bobMember.id }],
            })
            .expect(201);

        const expense = expRes.body.data.expenses[0];
        const bobShare = expense.shares.find((s: { memberId: string }) => s.memberId === bobMember.id);
        expect(bobShare.amount).toBe(500);

        // Bob sees the synced group AND broadcast notification!
        const bobGroups = await bob.get('/api/v1/splits/groups').expect(200);
        expect(bobGroups.body.data.some((g: { id: string }) => g.id === g1.id)).toBe(true);

        const bobNotifs = await bob.get('/api/v1/notifications/collab').expect(200);
        expect(bobNotifs.body.data.length).toBeGreaterThanOrEqual(1);

        // Bob verifies his share
        const verifyRes = await bob
            .post(`/api/v1/splits/expenses/${expense.id}/shares/${bobShare.id}/verify`)
            .send({ status: 'verified' })
            .expect(200);
        const updatedShare = verifyRes.body.data.expenses[0].shares.find((s: { id: string }) => s.id === bobShare.id);
        expect(updatedShare.verificationStatus).toBe('verified');

        // Create second group where Bob paid 600 equally
        const g2Res = await bob
            .post('/api/v1/splits/groups')
            .send({
                name: 'Flat 402',
                type: 'room',
                members: [{ name: 'Alice', email: 'alice@test.com' }],
            })
            .expect(201);
        const g2 = g2Res.body.data;
        const g2Bob = g2.members.find((m: { email: string }) => m.email === 'bob@test.com');
        const g2Alice = g2.members.find((m: { email: string }) => m.email === 'alice@test.com');
        await bob
            .post(`/api/v1/splits/groups/${g2.id}/expenses`)
            .send({
                title: 'Wi-Fi Bill',
                amount: 600,
                paidByMemberId: g2Bob.id,
                splitMethod: 'equal',
                date: '2026-12-26',
                allocations: [{ memberId: g2Bob.id }, { memberId: g2Alice.id }],
            })
            .expect(201);

        // Multi-event settlement: Bob owes 500 on Goa, Alice owes 300 on Flat => net Bob pays Alice 200!
        const preview = await alice
            .post('/api/v1/splits/settle-preview')
            .send({ groupIds: [g1.id, g2.id] })
            .expect(200);
        expect(preview.body.data.totalIncluded).toBe(1600);
        expect(preview.body.data.transfers).toHaveLength(1);
        expect(preview.body.data.transfers[0]).toMatchObject({ fromName: 'Bob', toName: 'Alice', amount: 200 });
    });

    it('creates Event Planner from template, updates RSVP/tasks, syncs to Splitwise, and shares read-only report', async () => {
        const alice = request.agent(app);
        await alice.post('/api/v1/auth/signup').send({ name: 'Alice', email: 'alice-ev@test.com', password: 'Password123!' }).expect(201);

        const tplRes = await alice.get('/api/v1/events/templates').expect(200);
        expect(tplRes.body.data.some((t: { type: string }) => t.type === 'wedding')).toBe(true);
        expect(tplRes.body.data.some((t: { type: string }) => t.type === 'kitty_party')).toBe(true);

        const evRes = await alice
            .post('/api/v1/events')
            .send({
                title: 'Family Diwali Puja',
                type: 'ceremonial',
                eventDate: '2026-11-08',
                applyTemplate: true,
                collaborators: [{ name: 'Sister', email: 'sis@test.com' }],
            })
            .expect(201);
        const ev = evRes.body.data;
        expect(ev.budgetItems.length).toBeGreaterThan(0);
        expect(ev.tasks.length).toBeGreaterThan(0);

        // Record actual spend, token/advance payment, vendor contact & itemized breakdown
        const updRes = await alice
            .patch(`/api/v1/events/${ev.id}/budget/${ev.budgetItems[0].id}`)
            .send({
                actualAmount: 5000,
                advanceAmount: 2000,
                advancePaidDate: '2026-10-20',
                advanceMode: 'upi',
                vendorName: 'Sharma Florists',
                vendorPhone: '+91 98111 22334',
                vendorEmail: 'sharma@flowers.in',
                vendorAddress: 'Sector 18 Market',
                lineItems: [
                    { name: 'Marigold Garlands', qty: 10, unitPrice: 200, notes: 'Fresh' },
                    { name: 'Stage Lighting', qty: 1, unitPrice: 3000, notes: 'LED' },
                ],
                status: 'deposit_paid',
            })
            .expect(200);
        const updatedItem = updRes.body.data.budgetItems[0];
        expect(updatedItem.advanceAmount).toBe(2000);
        expect(updatedItem.balanceDue).toBe(3000);
        expect(updatedItem.vendorPhone).toBe('+91 98111 22334');
        expect(updatedItem.lineItems).toHaveLength(2);
        expect(updatedItem.lineItemsTotal).toBe(5000);
        expect(updRes.body.data.summary.totalAdvance).toBe(2000);

        // Edit event details via PATCH /api/v1/events/:id
        const editEvRes = await alice
            .patch(`/api/v1/events/${ev.id}`)
            .send({ location: 'Home Courtyard', status: 'active' })
            .expect(200);
        expect(editEvRes.body.data.location).toBe('Home Courtyard');
        expect(editEvRes.body.data.status).toBe('active');

        const syncRes = await alice.post(`/api/v1/events/${ev.id}/sync-splitwise`).expect(201);
        expect(syncRes.body.data.created).toBe(true);
        expect(syncRes.body.data.group.expenses.length).toBe(1);

        // Add guest + confirm RSVP
        const gRes = await alice
            .post(`/api/v1/events/${ev.id}/guests`)
            .send({ name: 'Gupta Family', plusOnes: 2, groupTag: 'Family' })
            .expect(201);
        const guest = gRes.body.data.guests[0];
        const rsvpRes = await alice
            .patch(`/api/v1/events/${ev.id}/guests/${guest.id}`)
            .send({ rsvpStatus: 'confirmed' })
            .expect(200);
        expect(rsvpRes.body.data.summary.confirmedGuests).toBe(3);

        // Create shareable report, read publicly without auth, then revoke
        const shareRes = await alice
            .post('/api/v1/reports/share')
            .send({
                reportType: 'event_plan',
                title: 'Family Diwali Puja Report',
                expiresInDays: 7,
                payload: { eventDate: ev.eventDate, summary: rsvpRes.body.data.summary },
            })
            .expect(201);
        const token = shareRes.body.data.token;

        const pubRes = await request(app).get(`/api/v1/reports/public/${token}`).expect(200);
        expect(pubRes.body.data.title).toBe('Family Diwali Puja Report');
        expect(pubRes.body.data.viewsCount).toBe(1);

        await alice.delete(`/api/v1/reports/shared/${token}`).expect(200);
        await request(app).get(`/api/v1/reports/public/${token}`).expect(404);
    });

    it('blocks cross-user IDOR on split groups, events, shares, and settle-preview', async () => {
        const alice = request.agent(app);
        const bob = request.agent(app);
        const eve = request.agent(app);

        await alice.post('/api/v1/auth/signup').send({ name: 'Alice', email: 'alice-idor@test.com', password: 'Password123!' }).expect(201);
        await bob.post('/api/v1/auth/signup').send({ name: 'Bob', email: 'bob-idor@test.com', password: 'Password123!' }).expect(201);
        await eve.post('/api/v1/auth/signup').send({ name: 'Eve', email: 'eve-idor@test.com', password: 'Password123!' }).expect(201);

        // Alice creates a group inviting Bob (Eve is an outsider)
        // Put Bob at index 0 to verify organizer role is assigned by owner email, not idx === 0
        const gRes = await alice
            .post('/api/v1/splits/groups')
            .send({
                name: 'Alice Private Trip',
                type: 'trip',
                members: [
                    { name: 'Bob', email: 'bob-idor@test.com' },
                    { name: 'Alice', email: 'alice-idor@test.com' },
                ],
            })
            .expect(201);
        const group = gRes.body.data;
        const aliceMem = group.members.find((m: { email: string }) => m.email === 'alice-idor@test.com');
        const bobMem = group.members.find((m: { email: string }) => m.email === 'bob-idor@test.com');
        expect(aliceMem.role).toBe('organizer');
        expect(bobMem.role).toBe('member');

        // Rejects invalid non-empty email via Zod .email()
        await alice
            .post(`/api/v1/splits/groups/${group.id}/members`)
            .send({ name: 'Bad', email: 'not-an-email' })
            .expect(400);

        const expRes = await alice
            .post(`/api/v1/splits/groups/${group.id}/expenses`)
            .send({
                title: 'Private Hotel',
                amount: 2000,
                paidByMemberId: aliceMem.id,
                splitMethod: 'equal',
                date: '2026-12-26',
                allocations: [{ memberId: aliceMem.id }, { memberId: bobMem.id }],
            })
            .expect(201);
        const exp = expRes.body.data.expenses[0];
        const aliceShare = exp.shares.find((s: { memberId: string }) => s.memberId === aliceMem.id);
        const bobShare = exp.shares.find((s: { memberId: string }) => s.memberId === bobMem.id);

        // Rejects foreign memberId in allocations/paidByMemberId
        const otherGroupRes = await eve
            .post('/api/v1/splits/groups')
            .send({ name: 'Eve Group', type: 'other', members: [] })
            .expect(201);
        const eveMem = otherGroupRes.body.data.members[0];
        await alice
            .post(`/api/v1/splits/groups/${group.id}/expenses`)
            .send({
                title: 'Injected Member',
                amount: 100,
                paidByMemberId: aliceMem.id,
                splitMethod: 'equal',
                date: '2026-12-26',
                allocations: [{ memberId: eveMem.id }],
            })
            .expect(400);

        // Eve (outsider) is denied with 403 on every group endpoint
        await eve.get(`/api/v1/splits/groups/${group.id}`).expect(403);
        await eve.delete(`/api/v1/splits/groups/${group.id}`).expect(403);
        await eve.post(`/api/v1/splits/groups/${group.id}/members`).send({ name: 'Intruder' }).expect(403);
        await eve.post(`/api/v1/splits/groups/${group.id}/expenses`).send({
            title: 'Fake',
            amount: 10,
            paidByMemberId: aliceMem.id,
            splitMethod: 'equal',
            date: '2026-12-26',
            allocations: [{ memberId: aliceMem.id }],
        }).expect(403);
        await eve.delete(`/api/v1/splits/groups/${group.id}/expenses/${exp.id}`).expect(403);
        await eve.post(`/api/v1/splits/expenses/${exp.id}/shares/${bobShare.id}/verify`).send({ status: 'disputed' }).expect(403);
        await eve.post(`/api/v1/splits/groups/${group.id}/settlements`).send({
            fromMemberId: bobMem.id,
            toMemberId: aliceMem.id,
            amount: 500,
        }).expect(403);
        await eve.post('/api/v1/splits/settle-preview').send({ groupIds: [group.id] }).expect(403);
        await eve.post('/api/v1/splits/settle-preview').send({ groupIds: [], expenseIds: [exp.id] }).expect(403);

        // Non-organizer member Bob cannot delete group, add members, or verify Alice's share
        await bob.delete(`/api/v1/splits/groups/${group.id}`).expect(403);
        await bob.post(`/api/v1/splits/groups/${group.id}/members`).send({ name: 'Bob Friend' }).expect(403);
        await bob.post(`/api/v1/splits/expenses/${exp.id}/shares/${aliceShare.id}/verify`).send({ status: 'disputed' }).expect(403);
        // Bob can verify his own share
        await bob.post(`/api/v1/splits/expenses/${exp.id}/shares/${bobShare.id}/verify`).send({ status: 'verified' }).expect(200);

        // Alice creates a private event; Eve is denied on every event endpoint
        const evRes = await alice
            .post('/api/v1/events')
            .send({
                title: 'Alice Birthday',
                type: 'birthday',
                eventDate: '2026-12-30',
                applyTemplate: true,
            })
            .expect(201);
        const ev = evRes.body.data;

        await eve.get(`/api/v1/events/${ev.id}`).expect(403);
        await eve.patch(`/api/v1/events/${ev.id}`).send({ title: 'Hacked' }).expect(403);
        await eve.delete(`/api/v1/events/${ev.id}`).expect(403);
        await eve.post(`/api/v1/events/${ev.id}/budget`).send({ category: 'food', title: 'X', plannedAmount: 100 }).expect(403);
        await eve.patch(`/api/v1/events/${ev.id}/budget/${ev.budgetItems[0].id}`).send({ plannedAmount: 1 }).expect(403);
        await eve.delete(`/api/v1/events/${ev.id}/budget/${ev.budgetItems[0].id}`).expect(403);
        await eve.post(`/api/v1/events/${ev.id}/guests`).send({ name: 'Spy' }).expect(403);
        await eve.post(`/api/v1/events/${ev.id}/tasks`).send({ title: 'Spy Task' }).expect(403);
        await eve.post(`/api/v1/events/${ev.id}/sync-splitwise`).expect(403);

        // Invalid guest email rejected
        await alice.post(`/api/v1/events/${ev.id}/guests`).send({ name: 'Bad', email: 'bad-email' }).expect(400);
    });

    it('recovers syncEventToSplitwise when linkedSplitGroupId points to a deleted group', async () => {
        const alice = request.agent(app);
        await alice.post('/api/v1/auth/signup').send({ name: 'Alice', email: 'alice-recover@test.com', password: 'Password123!' }).expect(201);

        const evRes = await alice
            .post('/api/v1/events')
            .send({
                title: 'Reunion Dinner',
                type: 'birthday',
                eventDate: '2026-12-31',
                applyTemplate: true,
            })
            .expect(201);
        const ev = evRes.body.data;

        const firstSync = await alice.post(`/api/v1/events/${ev.id}/sync-splitwise`).expect(201);
        const firstGroupId = firstSync.body.data.group.id;
        expect(firstSync.body.data.created).toBe(true);

        // Re-sync returns existing group
        const repeatSync = await alice.post(`/api/v1/events/${ev.id}/sync-splitwise`).expect(201);
        expect(repeatSync.body.data.created).toBe(false);
        expect(repeatSync.body.data.group.id).toBe(firstGroupId);

        // Delete linked group and sync again — should recover by creating a new group
        await alice.delete(`/api/v1/splits/groups/${firstGroupId}`).expect(200);
        const recoveredSync = await alice.post(`/api/v1/events/${ev.id}/sync-splitwise`).expect(201);
        expect(recoveredSync.body.data.created).toBe(true);
        expect(recoveredSync.body.data.group.id).not.toBe(firstGroupId);
    });
});
