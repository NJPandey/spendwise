import crypto from 'node:crypto';
import { ConflictError, NotFoundError, UnauthorizedError } from '../../shared/errors.js';
import {
    generateSessionToken,
    hashPassword,
    hashSessionToken,
    verifyPassword,
} from './auth.crypto.js';
import {
    type ChangePasswordInput,
    type DeleteAccountInput,
    type SessionDTO,
    type SigninInput,
    type SignupInput,
    type UpdateProfileInput,
    type UserDTO,
} from './auth.model.js';
import { toUserDTO, type AuthRepository } from './auth.repository.js';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_PURGE_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

export interface AuthSessionContext {
    user: UserDTO;
    sessionId: string;
}

export interface AuthLifecycleHooks {
    onUserCreated?: (userId: string) => void;
    onUserDeleted?: (userId: string) => void;
}

export class AuthService {
    private lastPurgeAt = 0;

    constructor(
        private readonly repo: AuthRepository,
        private readonly hooks: AuthLifecycleHooks = {},
    ) {}

    async signup(input: SignupInput, userAgent = ''): Promise<{ user: UserDTO; token: string; expiresAt: string }> {
        const email = input.email.trim().toLowerCase();
        if (this.repo.findUserByEmail(email)) {
            throw new ConflictError('An account with this email already exists.');
        }

        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        const passwordHash = await hashPassword(input.password);

        const row = this.repo.createUser({
            id,
            email,
            name: input.name.trim(),
            password_hash: passwordHash,
            role: 'user',
            created_at: now,
            updated_at: now,
            last_login_at: now,
        });

        this.hooks.onUserCreated?.(row.id);

        const { token, expiresAt } = this.issueSession(row.id, userAgent);
        return { user: toUserDTO(row), token, expiresAt };
    }

    async signin(input: SigninInput, userAgent = ''): Promise<{ user: UserDTO; token: string; expiresAt: string }> {
        const email = input.email.trim().toLowerCase();
        const row = this.repo.findUserByEmail(email);
        if (!row) {
            throw new UnauthorizedError('Invalid email or password.');
        }

        const valid = await verifyPassword(input.password, row.password_hash);
        if (!valid) {
            throw new UnauthorizedError('Invalid email or password.');
        }

        this.repo.touchLastLogin(row.id);
        this.maybePurgeExpiredSessions();
        const refreshed = this.repo.findUserById(row.id)!;
        const { token, expiresAt } = this.issueSession(row.id, userAgent);
        return { user: toUserDTO(refreshed), token, expiresAt };
    }

    authenticateToken(rawToken: string | null | undefined): AuthSessionContext | null {
        if (!rawToken || rawToken.length < 16) return null;
        const tokenHash = hashSessionToken(rawToken);
        const found = this.repo.findActiveSessionByTokenHash(tokenHash);
        if (!found) return null;
        return {
            user: toUserDTO(found.user),
            sessionId: found.session.id,
        };
    }

    signout(rawToken: string | null | undefined): { signedOut: true } {
        if (rawToken) {
            this.repo.deleteSessionByTokenHash(hashSessionToken(rawToken));
        }
        return { signedOut: true };
    }

    getSessions(userId: string, currentSessionId: string): SessionDTO[] {
        return this.repo.listUserSessions(userId).map((s) => ({
            id: s.id,
            userAgent: s.user_agent || 'Browser session',
            createdAt: s.created_at,
            expiresAt: s.expires_at,
            isCurrent: s.id === currentSessionId,
        }));
    }

    revokeSession(userId: string, sessionId: string): { revokedId: string } {
        const ok = this.repo.deleteSessionById(userId, sessionId);
        if (!ok) throw new NotFoundError('Session not found.');
        return { revokedId: sessionId };
    }

    signoutOthers(userId: string, currentSessionId: string): { revokedCount: number } {
        return { revokedCount: this.repo.deleteOtherSessions(userId, currentSessionId) };
    }

    updateProfile(userId: string, input: UpdateProfileInput): UserDTO {
        const updated = this.repo.updateUserName(userId, input.name.trim());
        if (!updated) throw new NotFoundError('Account not found.');
        return toUserDTO(updated);
    }

    async changePassword(userId: string, currentSessionId: string, input: ChangePasswordInput): Promise<{ changed: true; revokedOtherSessions: number }> {
        const row = this.repo.findUserById(userId);
        if (!row) throw new NotFoundError('Account not found.');

        const ok = await verifyPassword(input.currentPassword, row.password_hash);
        if (!ok) throw new UnauthorizedError('Current password is incorrect.');

        const newHash = await hashPassword(input.newPassword);
        this.repo.updateUserPassword(userId, newHash);
        const revokedOtherSessions = this.repo.deleteOtherSessions(userId, currentSessionId);
        return { changed: true, revokedOtherSessions };
    }

    async deleteAccount(userId: string, input: DeleteAccountInput): Promise<{ deleted: true }> {
        const row = this.repo.findUserById(userId);
        if (!row) throw new NotFoundError('Account not found.');

        const ok = await verifyPassword(input.password, row.password_hash);
        if (!ok) throw new UnauthorizedError('Incorrect password.');

        this.repo.deleteAllUserSessions(userId);
        this.repo.deleteUser(userId);
        this.hooks.onUserDeleted?.(userId);
        return { deleted: true };
    }

    private maybePurgeExpiredSessions() {
        const now = Date.now();
        if (now - this.lastPurgeAt < SESSION_PURGE_INTERVAL_MS) return;
        this.lastPurgeAt = now;
        this.repo.purgeExpiredSessions();
    }

    private issueSession(userId: string, userAgent: string): { token: string; expiresAt: string } {
        const token = generateSessionToken();
        const now = Date.now();
        const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
        this.repo.createSession({
            id: crypto.randomUUID(),
            user_id: userId,
            token_hash: hashSessionToken(token),
            user_agent: userAgent.slice(0, 180),
            created_at: new Date(now).toISOString(),
            expires_at: expiresAt,
        });
        return { token, expiresAt };
    }
}
