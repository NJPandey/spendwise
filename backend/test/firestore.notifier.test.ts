import { describe, expect, it, vi } from 'vitest';
import { FirestoreNotifier, hashRecipientKey } from '../src/modules/notifications/firestore.notifier.js';

const sampleEvent = {
    id: 'notif-1',
    recipientEmail: 'Alice@Example.com',
    level: 'info' as const,
    title: 'New Goa trip split',
    message: 'Bob added Dinner (₹1,200)',
    entityType: 'split',
    entityId: 'grp-1',
    actionPath: '/splits',
    actionLabel: 'View split',
    createdAt: '2026-12-27T12:00:00Z',
};

describe('FirestoreNotifier (optional real-time notification fan-out)', () => {
    it('gracefully no-ops when FIREBASE_PROJECT_ID is not configured', async () => {
        const notifier = new FirestoreNotifier({ projectId: '' });
        expect(notifier.isEnabled()).toBe(false);
        const res = await notifier.publish(sampleEvent);
        expect(res).toEqual({ ok: true, skipped: true });
    });

    it('hashes recipient emails deterministically so PII never appears in Firestore paths', () => {
        const h1 = hashRecipientKey('Alice@Example.com');
        const h2 = hashRecipientKey('  alice@example.com ');
        expect(h1).toBe(h2);
        expect(h1).toHaveLength(32);
        expect(h1).not.toContain('alice');
        expect(h1).not.toContain('@');
    });

    it('publishes append-only notification document over Firestore REST API', async () => {
        const mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
        const notifier = new FirestoreNotifier({
            projectId: 'spendwise-prod',
            accessToken: 'tok-test-123',
            fetchImpl: mockFetch as unknown as typeof fetch,
        });

        const res = await notifier.publish(sampleEvent);
        expect(res).toEqual({ ok: true, status: 200 });
        expect(mockFetch).toHaveBeenCalledTimes(1);

        const [url, init] = mockFetch.mock.calls[0]!;
        expect(String(url)).toContain('/projects/spendwise-prod/databases/(default)/documents/notifications/');
        expect(String(url)).toContain(hashRecipientKey('Alice@Example.com'));
        expect(String(url)).not.toContain('alice@example.com');
        expect(init.method).toBe('PATCH');
        expect(init.headers.Authorization).toBe('Bearer tok-test-123');
    });

    it('handles HTTP failures gracefully without throwing', async () => {
        const mockFetch = vi.fn().mockResolvedValue({ ok: false, status: 403 });
        const notifier = new FirestoreNotifier({
            projectId: 'spendwise-prod',
            accessToken: 'tok-test-123',
            fetchImpl: mockFetch as unknown as typeof fetch,
        });

        const res = await notifier.publish(sampleEvent);
        expect(res).toEqual({ ok: false, status: 403 });
    });
});
