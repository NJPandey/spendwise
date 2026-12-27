import {
    type DbClient,
    type DbParam,
    type DbQueryResult,
    type DbStatement,
    normalizeTursoHttpUrl,
} from '../database.interface.js';

type HranaArg =
    | { type: 'null' }
    | { type: 'integer'; value: string }
    | { type: 'float'; value: number }
    | { type: 'text'; value: string }
    | { type: 'blob'; base64: string };

interface HranaResultRow {
    cols: Array<{ name: string | null }>;
    rows: Array<Array<{ type: string; value?: string | number | null }>>;
    affected_row_count: number;
    last_insert_rowid: string | null;
}

interface HranaPipelineResponse {
    results: Array<
        | { type: 'ok'; response: { type: 'execute'; result: HranaResultRow } | { type: 'close' } }
        | { type: 'error'; error: { message: string; code?: string } }
    >;
}

function encodeArg(arg: DbParam): HranaArg {
    if (arg === null || arg === undefined) return { type: 'null' };
    if (typeof arg === 'bigint') return { type: 'integer', value: arg.toString() };
    if (typeof arg === 'number') {
        if (Number.isInteger(arg)) return { type: 'integer', value: String(arg) };
        return { type: 'float', value: arg };
    }
    if (arg instanceof Uint8Array) {
        return { type: 'blob', base64: Buffer.from(arg).toString('base64') };
    }
    return { type: 'text', value: String(arg) };
}

function decodeCell(cell: { type: string; value?: string | number | null }): unknown {
    if (cell.type === 'null') return null;
    if (cell.type === 'integer') return Number(cell.value);
    if (cell.type === 'float') return Number(cell.value);
    if (cell.type === 'blob') return cell.value ?? null;
    return cell.value ?? '';
}

export interface TursoDriverOptions {
    url: string;
    authToken: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    maxRetries?: number;
}

const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_RETRIES = 2;

function isTransientHttpStatus(status: number): boolean {
    return status === 429 || status === 502 || status === 503 || status === 504 || status === 500;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Zero-dependency Turso / libSQL driver over the official Hrana HTTP v2 Pipeline API.
 * Compatible with Node 20+, serverless runtimes, and edge environments.
 */
export class TursoHttpDriver implements DbClient {
    readonly driver = 'turso' as const;
    readonly dialect = 'libsql' as const;

    private readonly endpoint: string;
    private readonly authToken: string;
    private readonly fetchImpl: typeof fetch;
    private readonly timeoutMs: number;
    private readonly maxRetries: number;

    constructor(options: TursoDriverOptions) {
        if (!options.url) {
            throw new Error('TursoHttpDriver requires TURSO_DATABASE_URL');
        }
        if (!options.authToken) {
            throw new Error('TursoHttpDriver requires TURSO_AUTH_TOKEN');
        }
        this.endpoint = `${normalizeTursoHttpUrl(options.url)}/v2/pipeline`;
        this.authToken = options.authToken;
        this.fetchImpl = options.fetchImpl ?? fetch;
        this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        this.maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;
    }

    async execute<T = Record<string, unknown>>(sql: string, args: DbParam[] = []): Promise<DbQueryResult<T>> {
        const [result] = await this.batch([{ sql, args }]);
        return result as DbQueryResult<T>;
    }

    async batch(statements: DbStatement[]): Promise<DbQueryResult[]> {
        if (statements.length === 0) return [];

        const requests = [
            ...statements.map((stmt) => ({
                type: 'execute' as const,
                stmt: {
                    sql: stmt.sql,
                    args: (stmt.args ?? []).map(encodeArg),
                },
            })),
            { type: 'close' as const },
        ];
        const requestBody = JSON.stringify({ requests });

        let lastError: unknown;
        for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), this.timeoutMs);

            try {
                const res = await this.fetchImpl(this.endpoint, {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${this.authToken}`,
                        'Content-Type': 'application/json',
                    },
                    body: requestBody,
                    signal: controller.signal,
                });

                if (!res.ok) {
                    const body = await res.text().catch(() => '');
                    const err = new Error(`Turso HTTP error ${res.status}: ${body.slice(0, 300)}`);
                    if (isTransientHttpStatus(res.status) && attempt < this.maxRetries) {
                        lastError = err;
                        await sleep(100 * (attempt + 1));
                        continue;
                    }
                    throw err;
                }

                const payload = (await res.json()) as HranaPipelineResponse;
                const output: DbQueryResult[] = [];

                for (let i = 0; i < statements.length; i++) {
                    const entry = payload.results[i];
                    if (!entry) {
                        throw new Error(`Turso response missing result at index ${i}`);
                    }
                    if (entry.type === 'error') {
                        throw new Error(`Turso SQL error [${entry.error.code ?? 'SQL_ERROR'}]: ${entry.error.message}`);
                    }
                    if (entry.response.type !== 'execute') continue;

                    const exec = entry.response.result;
                    const columns = exec.cols.map((c, idx) => c.name ?? `col_${idx}`);
                    const rows = exec.rows.map((row) => {
                        const obj: Record<string, unknown> = {};
                        columns.forEach((col, colIdx) => {
                            obj[col] = decodeCell(row[colIdx] ?? { type: 'null' });
                        });
                        return obj;
                    });

                    output.push({
                        rows,
                        columns,
                        rowsAffected: Number(exec.affected_row_count ?? 0),
                        lastInsertRowid: exec.last_insert_rowid ?? null,
                    });
                }

                return output;
            } catch (err) {
                lastError = err;
                const isNonRetryableSql = err instanceof Error && err.message.startsWith('Turso SQL error');
                const isNonRetryableHttp = err instanceof Error && /^Turso HTTP error (?!429|500|502|503|504)/.test(err.message);
                if (isNonRetryableSql || isNonRetryableHttp || attempt >= this.maxRetries) {
                    throw err;
                }
                await sleep(100 * (attempt + 1));
            } finally {
                clearTimeout(timer);
            }
        }

        throw lastError instanceof Error ? lastError : new Error('Turso HTTP request failed');
    }

    async ping() {
        const start = Date.now();
        await this.execute('SELECT 1 AS ok');
        return {
            ok: true,
            latencyMs: Date.now() - start,
            driver: this.driver,
            dialect: this.dialect,
        };
    }

    async close(): Promise<void> {
        // HTTP pipeline is stateless; each batch closes its stream.
    }
}
