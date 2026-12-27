import crypto from 'node:crypto';
import { logger } from '../../shared/logger.js';

export interface NotificationEvent {
    id: string;
    recipientEmail: string;
    level: 'info' | 'warning' | 'danger' | 'success';
    title: string;
    message: string;
    entityType: string;
    entityId: string;
    actionPath: string;
    actionLabel: string;
    createdAt: string;
}

export interface FirestoreNotifierOptions {
    projectId?: string;
    databaseId?: string;
    accessToken?: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
}

/**
 * Hashes recipient email so Firestore document paths never expose raw email PII.
 */
export function hashRecipientKey(email: string): string {
    return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32);
}

/**
 * Optional zero-dependency Cloud Firestore REST adapter for real-time broadcast
 * notifications (Splitwise splits, settlements, event reminders).
 *
 * Relational financial data (expenses, budgets, forecasts, insights) stays in
 * Turso/SQLite; Firestore is scoped strictly to append-only push notification events.
 * Gracefully no-ops when FIREBASE_PROJECT_ID is not configured.
 */
export class FirestoreNotifier {
    private readonly projectId: string;
    private readonly databaseId: string;
    private readonly accessToken?: string;
    private readonly fetchImpl: typeof fetch;
    private readonly timeoutMs: number;

    constructor(options: FirestoreNotifierOptions = {}) {
        this.projectId = (options.projectId ?? process.env.FIREBASE_PROJECT_ID ?? '').trim();
        this.databaseId = (options.databaseId ?? process.env.FIRESTORE_DATABASE_ID ?? '(default)').trim();
        this.accessToken = options.accessToken ?? process.env.FIRESTORE_ACCESS_TOKEN;
        this.fetchImpl = options.fetchImpl ?? fetch;
        this.timeoutMs = options.timeoutMs ?? 4000;
    }

    isEnabled(): boolean {
        return Boolean(this.projectId);
    }

    private buildDocumentUrl(event: NotificationEvent): string {
        const recipientHash = hashRecipientKey(event.recipientEmail);
        const docId = encodeURIComponent(event.id);
        return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents/notifications/${recipientHash}/items/${docId}`;
    }

    /**
     * Fetches a short-lived OAuth token from the Cloud Run / GCE metadata server
     * when running inside Google Cloud without an explicit FIRESTORE_ACCESS_TOKEN.
     */
    private async resolveAccessToken(): Promise<string | null> {
        if (this.accessToken) return this.accessToken;
        if (!process.env.K_SERVICE) return null; // Only probe metadata server on Cloud Run
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 1500);
            try {
                const res = await this.fetchImpl(
                    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
                    {
                        headers: { 'Metadata-Flavor': 'Google' },
                        signal: controller.signal,
                    },
                );
                if (!res.ok) return null;
                const data = (await res.json()) as { access_token?: string };
                return data.access_token ?? null;
            } finally {
                clearTimeout(timer);
            }
        } catch {
            return null;
        }
    }

    async publish(event: NotificationEvent): Promise<{ ok: boolean; skipped?: boolean; status?: number }> {
        if (!this.isEnabled()) {
            return { ok: true, skipped: true };
        }

        const token = await this.resolveAccessToken();
        if (!token) {
            return { ok: false, skipped: true };
        }

        const body = {
            fields: {
                id: { stringValue: event.id },
                level: { stringValue: event.level },
                title: { stringValue: event.title },
                message: { stringValue: event.message },
                entityType: { stringValue: event.entityType },
                entityId: { stringValue: event.entityId },
                actionPath: { stringValue: event.actionPath },
                actionLabel: { stringValue: event.actionLabel },
                isRead: { booleanValue: false },
                createdAt: { stringValue: event.createdAt },
            },
        };

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeoutMs);

        try {
            const res = await this.fetchImpl(this.buildDocumentUrl(event), {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
                signal: controller.signal,
            });
            if (!res.ok) {
                logger.warn('Firestore notification publish failed', { status: res.status, id: event.id });
                return { ok: false, status: res.status };
            }
            return { ok: true, status: res.status };
        } catch (err) {
            logger.warn('Firestore notification publish error', {
                id: event.id,
                message: err instanceof Error ? err.message : String(err),
            });
            return { ok: false };
        } finally {
            clearTimeout(timer);
        }
    }
}
