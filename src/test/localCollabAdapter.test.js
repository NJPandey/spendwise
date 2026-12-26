import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalCollabApi } from '../api/localCollabAdapter';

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
    });
});
