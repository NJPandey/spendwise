import { Inject, Injectable } from '@nestjs/common';
import type { AppConfig } from '../../config/env.js';
import {
    type DbClient,
    maskSecret,
    normalizeTursoHttpUrl,
} from '../../db/database.interface.js';
import { SPENDWISE_SCHEMA_TABLES, loadTursoSchemaSql } from '../../db/schema/index.js';
import type { DatabaseHealthDTO, DatabaseStatusDTO } from './database.model.js';

export const DATABASE_CLIENT_TOKEN = Symbol('DATABASE_CLIENT_TOKEN');
export const DATABASE_CONFIG_TOKEN = Symbol('DATABASE_CONFIG_TOKEN');

/**
 * Spring-Boot-style `@Injectable()` service encapsulating database driver status,
 * health checks, and schema introspection across SQLite, Turso/libSQL, and future Postgres.
 */
@Injectable()
export class DatabaseService {
    private cachedDdlLengthBytes: number | null = null;

    constructor(
        @Inject(DATABASE_CONFIG_TOKEN) private readonly config: AppConfig | null,
        @Inject(DATABASE_CLIENT_TOKEN) private readonly client: DbClient | null,
    ) {}

    getStatus(): DatabaseStatusDTO {
        const driver = this.config?.database.driver ?? 'sqlite';
        const dialect = driver === 'turso' ? 'libsql' : driver === 'postgres' ? 'postgres' : 'sqlite';
        const rawTursoUrl = this.config?.database.tursoUrl;
        const endpointMasked =
            driver === 'turso' && rawTursoUrl
                ? normalizeTursoHttpUrl(rawTursoUrl)
                : driver === 'sqlite'
                    ? this.config?.dbPath ?? 'data/spendwise.db'
                    : null;

        return {
            driver,
            dialect,
            configured: driver === 'turso' ? Boolean(rawTursoUrl && this.config?.database.tursoAuthToken) : true,
            endpointMasked,
            tokenMasked: driver === 'turso' ? maskSecret(this.config?.database.tursoAuthToken) : null,
            readOnlyTokenConfigured: Boolean(this.config?.database.tursoReadOnlyToken),
            migrationReady: true,
            supportedDrivers: ['sqlite', 'turso', 'postgres'],
            tableCount: SPENDWISE_SCHEMA_TABLES.length,
        };
    }

    async checkHealth(): Promise<DatabaseHealthDTO> {
        const driver = this.config?.database.driver ?? 'sqlite';
        const dialect = driver === 'turso' ? 'libsql' : driver === 'postgres' ? 'postgres' : 'sqlite';

        if (!this.client) {
            return {
                ok: true,
                driver,
                dialect,
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                message: 'No external DbClient bound; workspace SQLite active.',
            };
        }

        try {
            const ping = await this.client.ping();
            return {
                ok: ping.ok,
                driver: ping.driver,
                dialect: ping.dialect,
                latencyMs: ping.latencyMs,
                checkedAt: new Date().toISOString(),
            };
        } catch (err) {
            return {
                ok: false,
                driver,
                dialect,
                latencyMs: 0,
                checkedAt: new Date().toISOString(),
                message: err instanceof Error ? err.message : String(err),
            };
        }
    }

    getSchemaMetadata() {
        if (this.cachedDdlLengthBytes === null) {
            this.cachedDdlLengthBytes = loadTursoSchemaSql().length;
        }
        return {
            tables: SPENDWISE_SCHEMA_TABLES,
            tableCount: SPENDWISE_SCHEMA_TABLES.length,
            ddlLengthBytes: this.cachedDdlLengthBytes,
            dialect: 'libsql / sqlite',
        };
    }
}
