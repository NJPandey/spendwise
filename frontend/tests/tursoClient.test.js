import { describe, expect, it, vi } from 'vitest';
import {
    clearTursoRuntimeConfig,
    createTursoBrowserClient,
    getTursoRuntimeConfig,
    normalizeTursoUrl,
    saveTursoRuntimeConfig,
} from '../src/api/tursoClient';

describe('tursoClient (browser direct-to-Turso HTTP v2 pipeline)', () => {
    it('normalizes libsql:// URLs to https://', () => {
        expect(normalizeTursoUrl('libsql://spendwise-app.turso.io/')).toBe('https://spendwise-app.turso.io');
        expect(normalizeTursoUrl('https://spendwise-app.turso.io')).toBe('https://spendwise-app.turso.io');
    });

    it('stores and clears runtime config in sessionStorage', () => {
        clearTursoRuntimeConfig();
        expect(getTursoRuntimeConfig()).toBeNull();

        saveTursoRuntimeConfig({
            url: 'libsql://my-db.turso.io',
            authToken: 'tok-abc',
        });

        expect(getTursoRuntimeConfig()).toEqual({
            url: 'https://my-db.turso.io',
            authToken: 'tok-abc',
            source: 'session',
        });

        clearTursoRuntimeConfig();
        expect(getTursoRuntimeConfig()).toBeNull();
    });

    it('encodes parameters and decodes Hrana rows cleanly', async () => {
        const mockFetch = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({
                results: [
                    {
                        type: 'ok',
                        response: {
                            type: 'execute',
                            result: {
                                cols: [{ name: 'ok' }, { name: 'label' }],
                                rows: [[{ type: 'integer', value: '1' }, { type: 'text', value: 'Food' }]],
                                affected_row_count: 0,
                                last_insert_rowid: null,
                            },
                        },
                    },
                    { type: 'ok', response: { type: 'close' } },
                ],
            }),
        });

        const client = createTursoBrowserClient({
            url: 'libsql://my-db.turso.io',
            authToken: 'tok-abc',
            fetchImpl: mockFetch,
        });

        const res = await client.execute('SELECT 1 AS ok, label FROM categories WHERE id = ?', ['food']);
        expect(res.rows).toEqual([{ ok: 1, label: 'Food' }]);
        expect(mockFetch).toHaveBeenCalledWith(
            'https://my-db.turso.io/v2/pipeline',
            expect.objectContaining({ method: 'POST' }),
        );
    });
});
