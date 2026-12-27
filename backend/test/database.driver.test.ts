import { describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { createDatabase } from '../src/db/connection.js';
import { maskSecret, normalizeTursoHttpUrl } from '../src/db/database.interface.js';
import { SqliteDriver } from '../src/db/drivers/sqlite.driver.js';
import { TursoHttpDriver } from '../src/db/drivers/turso.driver.js';
import { createDatabaseDriver } from '../src/db/drivers/driver.factory.js';
import { loadTursoSchemaSql, SPENDWISE_SCHEMA_TABLES } from '../src/db/schema/index.js';
import { DatabaseModule } from '../src/modules/database/database.module.js';
import { DatabaseController } from '../src/modules/database/database.controller.js';
import { DatabaseService } from '../src/modules/database/database.service.js';
import { loadConfig } from '../src/config/env.js';

describe('Pluggable Database Drivers & Turso/libSQL Support', () => {
    it('normalizes libsql:// URLs to https:// and masks secrets safely', () => {
        expect(normalizeTursoHttpUrl('libsql://spendwise-org.turso.io/')).toBe('https://spendwise-org.turso.io');
        expect(normalizeTursoHttpUrl('https://spendwise-org.turso.io')).toBe('https://spendwise-org.turso.io');
        expect(maskSecret('super-secret-turso-token-1234')).toBe('supe...1234');
        expect(maskSecret('short')).toBe('****');
        expect(maskSecret(undefined)).toBeNull();
    });

    it('applies full turso-schema.sql cleanly on SQLite/libSQL and supports SqliteDriver CRUD + batch', async () => {
        const rawDb = createDatabase(':memory:');
        const ddl = loadTursoSchemaSql();
        rawDb.exec(ddl);

        const driver = new SqliteDriver(rawDb, true);
        const ping = await driver.ping();
        expect(ping.ok).toBe(true);
        expect(ping.driver).toBe('sqlite');

        const tables = await driver.execute<{ name: string }>(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        );
        const names = new Set(tables.rows.map((r) => r.name));
        for (const t of SPENDWISE_SCHEMA_TABLES) {
            expect(names.has(t.name)).toBe(true);
        }

        await driver.batch([
            {
                sql: 'INSERT INTO categories (id, label, grp, color, icon, created_at) VALUES (?, ?, ?, ?, ?, ?)',
                args: ['food', 'Food', 'essentials', '#0D9488', 'utensils', '2026-01-01T00:00:00Z'],
            },
            {
                sql: 'INSERT INTO expenses (id, title, amount, category_id, date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                args: ['exp-1', 'Lunch', 250.5, 'food', '2026-01-02', '2026-01-02T12:00:00Z', '2026-01-02T12:00:00Z'],
            },
        ]);

        const res = await driver.execute<{ id: string; title: string; amount: number }>(
            'SELECT id, title, amount FROM expenses WHERE id = ?',
            ['exp-1'],
        );
        expect(res.rows).toHaveLength(1);
        expect(res.rows[0].title).toBe('Lunch');
        expect(res.rows[0].amount).toBe(250.5);

        await driver.close();
    });

    it('executes parameterized queries and batches via TursoHttpDriver Hrana v2 pipeline', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                results: [
                    {
                        type: 'ok',
                        response: {
                            type: 'execute',
                            result: {
                                cols: [{ name: 'id' }, { name: 'amount' }, { name: 'title' }],
                                rows: [[{ type: 'text', value: 'e1' }, { type: 'float', value: 199.5 }, { type: 'text', value: 'Coffee' }]],
                                affected_row_count: 0,
                                last_insert_rowid: null,
                            },
                        },
                    },
                    { type: 'ok', response: { type: 'close' } },
                ],
            }),
        });

        const driver = new TursoHttpDriver({
            url: 'libsql://spendwise-demo.turso.io',
            authToken: 'test-token-123456',
            fetchImpl: mockFetch as unknown as typeof fetch,
        });

        const result = await driver.execute<{ id: string; amount: number; title: string }>(
            'SELECT id, amount, title FROM expenses WHERE amount > ?',
            [100],
        );

        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [url, init] = mockFetch.mock.calls[0];
        expect(url).toBe('https://spendwise-demo.turso.io/v2/pipeline');
        expect(init.headers.Authorization).toBe('Bearer test-token-123456');
        expect(result.rows).toEqual([{ id: 'e1', amount: 199.5, title: 'Coffee' }]);
    });

    it('retries transient 503 errors in TursoHttpDriver before succeeding', async () => {
        const mockFetch = vi
            .fn()
            .mockResolvedValueOnce({
                ok: false,
                status: 503,
                text: async () => 'Service Unavailable',
            })
            .mockResolvedValueOnce({
                ok: true,
                json: async () => ({
                    results: [
                        {
                            type: 'ok',
                            response: {
                                type: 'execute',
                                result: {
                                    cols: [{ name: 'ok' }],
                                    rows: [[{ type: 'integer', value: '1' }]],
                                    affected_row_count: 0,
                                    last_insert_rowid: null,
                                },
                            },
                        },
                        { type: 'ok', response: { type: 'close' } },
                    ],
                }),
            });

        const driver = new TursoHttpDriver({
            url: 'libsql://spendwise-demo.turso.io',
            authToken: 'test-token-123456',
            fetchImpl: mockFetch as unknown as typeof fetch,
            maxRetries: 1,
        });

        const ping = await driver.ping();
        expect(ping.ok).toBe(true);
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('validates driver factory configuration errors clearly', () => {
        expect(() =>
            createDatabaseDriver({ driver: 'turso' }),
        ).toThrow(/TURSO_DATABASE_URL/);

        expect(() =>
            createDatabaseDriver({ driver: 'postgres' }),
        ).toThrow(/PostgresDriver/);

        const sqliteDriver = createDatabaseDriver({ driver: 'sqlite', sqlitePath: ':memory:' });
        expect(sqliteDriver.driver).toBe('sqlite');
    });

    it('wires NestJS DatabaseModule with masked credentials and health endpoint', async () => {
        const config = {
            ...loadConfig(),
            database: {
                driver: 'turso' as const,
                tursoUrl: 'libsql://spendwise-prod.turso.io',
                tursoAuthToken: 'secret-rw-token-9876',
                tursoReadOnlyToken: 'secret-ro-token-5432',
            },
        };

        const mockClient = {
            driver: 'turso' as const,
            dialect: 'libsql' as const,
            execute: vi.fn(),
            batch: vi.fn(),
            ping: vi.fn().mockResolvedValue({ ok: true, latencyMs: 12, driver: 'turso', dialect: 'libsql' }),
            close: vi.fn(),
        };

        const moduleRef = await Test.createTestingModule({
            imports: [DatabaseModule.forRoot(config, mockClient)],
        }).compile();

        const controller = moduleRef.get(DatabaseController);
        const service = moduleRef.get(DatabaseService);
        expect(service).toBeDefined();

        const status = controller.getStatus();
        expect(status.data.driver).toBe('turso');
        expect(status.data.configured).toBe(true);
        expect(status.data.endpointMasked).toBe('https://spendwise-prod.turso.io');
        expect(status.data.tokenMasked).toBe('secr...9876');
        expect(status.data.readOnlyTokenConfigured).toBe(true);
        expect(status.data.tableCount).toBe(SPENDWISE_SCHEMA_TABLES.length);

        const health = await controller.getHealth();
        expect(health.data.ok).toBe(true);
        expect(health.data.latencyMs).toBe(12);

        const schema = controller.getSchema();
        expect(schema.data.tableCount).toBe(SPENDWISE_SCHEMA_TABLES.length);
    });
});
