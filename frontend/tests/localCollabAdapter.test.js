import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalCollabApi } from '../src/api/localCollabAdapter';

describe('localCollabAdapter Promise contract (GitHub Pages mode)', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('returns Promises from collabNotifications, splits, events, and reports methods', async () => {
        const api = createLocalCollabApi(() => null);

        const notifsP = api.collabNotifications.list();
        expect(typeof notifsP.then).toBe('function');
        const notifs = await notifsP;
        expect(Array.isArray(notifs.data)).toBe(true);
        expect(notifs.data.length).toBeGreaterThan(0);

        const groupsP = api.splits.listGroups();
        expect(typeof groupsP.then).toBe('function');
        const groups = await groupsP;
        expect(groups.data.length).toBeGreaterThan(0);

        const eventsP = api.events.list();
        expect(typeof eventsP.then).toBe('function');
        const events = await eventsP;
        expect(events.data.length).toBeGreaterThan(0);

        const shareP = api.reports.share({
            reportType: 'event_plan',
            title: 'Test Share',
            expiresInDays: 7,
            payload: { ok: true },
        });
        expect(typeof shareP.then).toBe('function');
        const shared = await shareP;
        const pub = await api.reports.getPublic(shared.data.token);
        expect(pub.data.title).toBe('Test Share');
        await api.reports.revoke(shared.data.token);
        await expect(api.reports.getPublic('invalid-token-999')).rejects.toThrow(/invalid or has been revoked/i);
    });

    it('runs full Splitwise and Event Planner workflows in browser-local mode', async () => {
        const api = createLocalCollabApi(() => null);

        // Create group, add expense (equal, percent, shares), verify, settle & preview
        const gRes = await api.splits.createGroup({
            name: 'Weekend Trek',
            type: 'trip',
            members: [
                { name: 'Alice', email: 'alice@demo.local' },
                { name: 'Bob', email: 'bob@demo.local' },
            ],
        });
        const g = gRes.data;
        expect(g.members.length).toBeGreaterThanOrEqual(2);

        const expEqual = await api.splits.addExpense(g.id, {
            title: 'Cab Ride',
            amount: 900,
            paidByMemberId: g.members[0].id,
            splitMethod: 'equal',
            allocations: g.members.map((m) => ({ memberId: m.id })),
        });
        const firstExp = expEqual.data.expenses[0];
        const targetShare = firstExp.shares.find((s) => s.verificationStatus === 'pending');
        if (targetShare) {
            await api.splits.verifyShare(firstExp.id, targetShare.id, { status: 'verified' });
        }

        await api.splits.addExpense(g.id, {
            title: 'Snacks',
            amount: 1000,
            paidByMemberId: g.members[1].id,
            splitMethod: 'percent',
            allocations: g.members.map((m, i) => ({
                memberId: m.id,
                value: i === 0 ? 50 : i === 1 ? 50 : 0,
            })),
        });

        await api.splits.recordSettlement(g.id, {
            fromMemberId: g.members[1].id,
            toMemberId: g.members[0].id,
            amount: 100,
            method: 'upi',
        });

        const preview = await api.splits.settlePreview([g.id]);
        expect(preview.data.expenseCount).toBe(2);

        // Mark collab notifications read
        const notifs = await api.collabNotifications.list();
        if (notifs.data[0]) await api.collabNotifications.markRead(notifs.data[0].id);
        await api.collabNotifications.markAllRead();

        // Event Planner lifecycle + sync to Splitwise
        const templates = await api.events.templates();
        expect(templates.data.length).toBeGreaterThan(0);

        const evRes = await api.events.create({
            title: 'Test Birthday',
            type: 'birthday',
            eventDate: '2027-02-14',
            location: 'Cafe',
            applyTemplate: true,
        });
        const ev = evRes.data;
        const withBudget = await api.events.addBudgetItem(ev.id, {
            category: 'Cake',
            title: 'Chocolate Truffle',
            plannedAmount: 2000,
            actualAmount: 1800,
            advanceAmount: 500,
            vendorName: 'Sweet Oven',
            vendorPhone: '+91 98000 00001',
            lineItems: [{ id: 'li1', name: '2kg Tier Cake', qty: 1, unitPrice: 1800, notes: '' }],
        });
        const addedItem = withBudget.data.budgetItems[withBudget.data.budgetItems.length - 1];
        expect(addedItem.advanceAmount).toBe(500);
        expect(addedItem.balanceDue).toBe(1300);
        expect(addedItem.lineItemsTotal).toBe(1800);
        await api.events.update(ev.id, { location: 'Rooftop Lounge', status: 'active' });
        await api.events.updateBudgetItem(ev.id, addedItem.id, { status: 'paid' });

        const withGuest = await api.events.addGuest(ev.id, { name: 'Riya', plusOnes: 1 });
        const addedGuest = withGuest.data.guests[withGuest.data.guests.length - 1];
        await api.events.updateGuestRsvp(ev.id, addedGuest.id, 'confirmed');

        const withTask = await api.events.addTask(ev.id, { title: 'Order balloons' });
        const addedTask = withTask.data.tasks[withTask.data.tasks.length - 1];
        await api.events.toggleTask(ev.id, addedTask.id, true);

        const synced = await api.events.syncSplitwise(ev.id);
        expect(synced.data.created).toBe(true);
        expect(synced.data.group.expenses.length).toBe(1);

        await api.events.deleteTask(ev.id, addedTask.id);
        await api.events.deleteGuest(ev.id, addedGuest.id);
        await api.events.deleteBudgetItem(ev.id, addedItem.id);
        await api.events.remove(ev.id);
        await api.splits.deleteGroup(g.id);
    });

    it('namespaces collab storage per user so local accounts do not leak data', async () => {
        let activeUser = { id: 'user-a', name: 'Alice', email: 'alice@example.com' };
        const api = createLocalCollabApi(() => activeUser);

        const groupA = await api.splits.createGroup({
            name: 'Alice Secret Trip',
            type: 'trip',
            members: [{ name: 'Alice', email: 'alice@example.com' }],
        });
        expect((await api.splits.listGroups()).data.some((g) => g.id === groupA.data.id)).toBe(true);

        // Switch to User B
        activeUser = { id: 'user-b', name: 'Bob', email: 'bob@example.com' };
        const groupsB = await api.splits.listGroups();
        expect(groupsB.data.some((g) => g.id === groupA.data.id)).toBe(false);
        expect(groupsB.data).toHaveLength(0);

        // Switch back to User A
        activeUser = { id: 'user-a', name: 'Alice', email: 'alice@example.com' };
        expect((await api.splits.listGroups()).data.some((g) => g.id === groupA.data.id)).toBe(true);
    });

    it('rejects expired shared report links in reports.getPublic', async () => {
        const api = createLocalCollabApi(() => null);
        const shared = await api.reports.share({
            reportType: 'event_plan',
            title: 'Expired Report',
            expiresInDays: -1,
            payload: { ok: true },
        });
        await expect(api.reports.getPublic(shared.data.token)).rejects.toThrow(/expired/i);
    });

    it('rejects negative and NaN allocation values in computeShares', async () => {
        const api = createLocalCollabApi(() => null);
        const gRes = await api.splits.createGroup({
            name: 'Validation Group',
            type: 'trip',
            members: [
                { name: 'Alice', email: 'alice@demo.local' },
                { name: 'Bob', email: 'bob@demo.local' },
            ],
        });
        const [m1, m2] = gRes.data.members;

        await expect(
            api.splits.addExpense(gRes.data.id, {
                title: 'Negative Exact',
                amount: 100,
                paidByMemberId: m1.id,
                splitMethod: 'exact',
                allocations: [
                    { memberId: m1.id, value: 150 },
                    { memberId: m2.id, value: -50 },
                ],
            }),
        ).rejects.toThrow(/non-negative/i);

        await expect(
            api.splits.addExpense(gRes.data.id, {
                title: 'NaN Percent',
                amount: 100,
                paidByMemberId: m1.id,
                splitMethod: 'percent',
                allocations: [
                    { memberId: m1.id, value: Number.NaN },
                    { memberId: m2.id, value: 50 },
                ],
            }),
        ).rejects.toThrow(/non-negative|finite/i);
    });
});
