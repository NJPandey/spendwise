import type { AppDatabase } from '../../db/connection.js';
import type { UserDTO } from './auth.model.js';

export interface UserRow {
    id: string;
    email: string;
    name: string;
    password_hash: string;
    role: 'user' | 'admin';
    created_at: string;
    updated_at: string;
    last_login_at: string | null;
}

export interface SessionRow {
    id: string;
    user_id: string;
    token_hash: string;
    user_agent: string;
    created_at: string;
    expires_at: string;
}

export const toUserDTO = (row: UserRow): UserDTO => ({
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
});

export function initAuthSchema(db: AppDatabase): void {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            last_login_at TEXT
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);

        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            user_agent TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        );

        CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
        CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
    `);
}

export class AuthRepository {
    constructor(private readonly db: AppDatabase) {
        initAuthSchema(db);
    }

    findUserByEmail(email: string): UserRow | null {
        const row = this.db
            .prepare('SELECT * FROM users WHERE email = ?')
            .get(email.toLowerCase()) as unknown as UserRow | undefined;
        return row ?? null;
    }

    findUserById(id: string): UserRow | null {
        const row = this.db
            .prepare('SELECT * FROM users WHERE id = ?')
            .get(id) as unknown as UserRow | undefined;
        return row ?? null;
    }

    createUser(user: Omit<UserRow, 'last_login_at'> & { last_login_at?: string | null }): UserRow {
        this.db
            .prepare(`
                INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at, last_login_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                user.id,
                user.email.toLowerCase(),
                user.name,
                user.password_hash,
                user.role,
                user.created_at,
                user.updated_at,
                user.last_login_at ?? null,
            );
        return this.findUserById(user.id)!;
    }

    updateUserName(id: string, name: string): UserRow | null {
        this.db
            .prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?')
            .run(name, new Date().toISOString(), id);
        return this.findUserById(id);
    }

    updateUserPassword(id: string, passwordHash: string): void {
        this.db
            .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
            .run(passwordHash, new Date().toISOString(), id);
    }

    touchLastLogin(id: string): void {
        const now = new Date().toISOString();
        this.db
            .prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
            .run(now, now, id);
    }

    deleteUser(id: string): boolean {
        const res = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
        return Number(res.changes) > 0;
    }

    createSession(session: SessionRow): SessionRow {
        this.db
            .prepare(`
                INSERT INTO sessions (id, user_id, token_hash, user_agent, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
            `)
            .run(
                session.id,
                session.user_id,
                session.token_hash,
                session.user_agent,
                session.created_at,
                session.expires_at,
            );
        return session;
    }

    findActiveSessionByTokenHash(tokenHash: string): { session: SessionRow; user: UserRow } | null {
        const now = new Date().toISOString();
        const row = this.db
            .prepare(`
                SELECT
                    s.id AS s_id, s.user_id AS s_user_id, s.token_hash AS s_token_hash,
                    s.user_agent AS s_user_agent, s.created_at AS s_created_at, s.expires_at AS s_expires_at,
                    u.id AS u_id, u.email AS u_email, u.name AS u_name, u.password_hash AS u_password_hash,
                    u.role AS u_role, u.created_at AS u_created_at, u.updated_at AS u_updated_at,
                    u.last_login_at AS u_last_login_at
                FROM sessions s
                INNER JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = ? AND s.expires_at > ?
            `)
            .get(tokenHash, now) as Record<string, string | null> | undefined;
        if (!row) return null;
        return {
            session: {
                id: row.s_id!,
                user_id: row.s_user_id!,
                token_hash: row.s_token_hash!,
                user_agent: row.s_user_agent ?? '',
                created_at: row.s_created_at!,
                expires_at: row.s_expires_at!,
            },
            user: {
                id: row.u_id!,
                email: row.u_email!,
                name: row.u_name!,
                password_hash: row.u_password_hash!,
                role: (row.u_role as 'user' | 'admin') ?? 'user',
                created_at: row.u_created_at!,
                updated_at: row.u_updated_at!,
                last_login_at: row.u_last_login_at ?? null,
            },
        };
    }

    listUserSessions(userId: string): SessionRow[] {
        const now = new Date().toISOString();
        return this.db
            .prepare('SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC')
            .all(userId, now) as unknown as SessionRow[];
    }

    deleteSessionById(userId: string, sessionId: string): boolean {
        const res = this.db
            .prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?')
            .run(sessionId, userId);
        return Number(res.changes) > 0;
    }

    deleteSessionByTokenHash(tokenHash: string): void {
        this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }

    deleteOtherSessions(userId: string, keepSessionId: string): number {
        const res = this.db
            .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
            .run(userId, keepSessionId);
        return Number(res.changes);
    }

    deleteAllUserSessions(userId: string): number {
        const res = this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
        return Number(res.changes);
    }

    purgeExpiredSessions(): number {
        const now = new Date().toISOString();
        const res = this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
        return Number(res.changes);
    }
}
