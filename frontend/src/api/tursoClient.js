/**
 * Zero-dependency browser client for Turso (libSQL) Hrana HTTP v2 Pipeline API.
 *
 * SECURITY WARNING:
 *   Never commit or bundle a read-write TURSO_AUTH_TOKEN into a public static build
 *   (e.g., GitHub Pages). For production apps, route browser requests through the
 *   NestJS backend where tokens stay in server-side env vars / GitHub Secrets.
 *   Direct browser access is intended for private/self-hosted deployments or
 *   user-supplied runtime tokens stored only in local sessionStorage.
 */

const SESSION_CONFIG_KEY = 'spendwise_turso_runtime_config';

export function normalizeTursoUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (trimmed.startsWith('libsql://')) {
        return `https://${trimmed.slice('libsql://'.length)}`;
    }
    return trimmed;
}

function encodeArg(value) {
    if (value === null || value === undefined) return { type: 'null' };
    if (typeof value === 'bigint') return { type: 'integer', value: value.toString() };
    if (typeof value === 'number') {
        if (Number.isInteger(value)) return { type: 'integer', value: String(value) };
        return { type: 'float', value };
    }
    return { type: 'text', value: String(value) };
}

function decodeCell(cell) {
    if (!cell || cell.type === 'null') return null;
    if (cell.type === 'integer' || cell.type === 'float') return Number(cell.value);
    return cell.value ?? '';
}

export function getTursoRuntimeConfig() {
    const envUrl = import.meta.env?.VITE_TURSO_DATABASE_URL || '';
    const envToken = import.meta.env?.VITE_TURSO_AUTH_TOKEN || '';
    if (envUrl && envToken) {
        return {
            url: normalizeTursoUrl(envUrl),
            authToken: envToken,
            source: 'env',
        };
    }

    try {
        const saved = sessionStorage.getItem(SESSION_CONFIG_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed?.url && parsed?.authToken) {
                return {
                    url: normalizeTursoUrl(parsed.url),
                    authToken: String(parsed.authToken),
                    source: 'session',
                };
            }
        }
    } catch {
        // ignore storage errors in restricted contexts
    }

    return null;
}

export function saveTursoRuntimeConfig({ url, authToken }) {
    if (!url || !authToken) {
        throw new Error('Both Turso database URL and auth token are required.');
    }
    const normalized = {
        url: normalizeTursoUrl(url),
        authToken: String(authToken).trim(),
    };
    sessionStorage.setItem(SESSION_CONFIG_KEY, JSON.stringify(normalized));
    return { ...normalized, source: 'session' };
}

export function clearTursoRuntimeConfig() {
    try {
        sessionStorage.removeItem(SESSION_CONFIG_KEY);
    } catch {
        // ignore
    }
}

export function createTursoBrowserClient({ url, authToken, fetchImpl = fetch } = {}) {
    if (!url || !authToken) {
        throw new Error('createTursoBrowserClient requires url and authToken');
    }
    const endpoint = `${normalizeTursoUrl(url)}/v2/pipeline`;

    async function batch(statements = []) {
        if (statements.length === 0) return [];
        const requests = [
            ...statements.map((stmt) => ({
                type: 'execute',
                stmt: {
                    sql: stmt.sql,
                    args: (stmt.args || []).map(encodeArg),
                },
            })),
            { type: 'close' },
        ];

        const res = await fetchImpl(endpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${authToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ requests }),
        });

        if (!res.ok) {
            const body = await res.text().catch(() => '');
            throw new Error(`Turso HTTP error ${res.status}: ${body.slice(0, 240)}`);
        }

        const payload = await res.json();
        return statements.map((_, idx) => {
            const entry = payload.results?.[idx];
            if (!entry) throw new Error(`Turso response missing result at index ${idx}`);
            if (entry.type === 'error') {
                throw new Error(`Turso SQL error [${entry.error?.code || 'SQL_ERROR'}]: ${entry.error?.message || 'Unknown error'}`);
            }
            const exec = entry.response?.result;
            const columns = (exec?.cols || []).map((c, cIdx) => c.name || `col_${cIdx}`);
            const rows = (exec?.rows || []).map((row) => {
                const obj = {};
                columns.forEach((col, colIdx) => {
                    obj[col] = decodeCell(row[colIdx]);
                });
                return obj;
            });
            return {
                rows,
                columns,
                rowsAffected: Number(exec?.affected_row_count || 0),
                lastInsertRowid: exec?.last_insert_rowid ?? null,
            };
        });
    }

    async function execute(sql, args = []) {
        const [result] = await batch([{ sql, args }]);
        return result;
    }

    async function ping() {
        const start = Date.now();
        await execute('SELECT 1 AS ok');
        return {
            ok: true,
            latencyMs: Date.now() - start,
            driver: 'turso',
            dialect: 'libsql',
        };
    }

    return { execute, batch, ping, endpoint };
}
