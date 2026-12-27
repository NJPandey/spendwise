import type { DbDialect, DbDriverName } from '../../db/database.interface.js';

export interface DatabaseStatusDTO {
    driver: DbDriverName;
    dialect: DbDialect;
    configured: boolean;
    endpointMasked: string | null;
    tokenMasked: string | null;
    readOnlyTokenConfigured: boolean;
    migrationReady: boolean;
    supportedDrivers: DbDriverName[];
    tableCount: number;
}

export interface DatabaseHealthDTO {
    ok: boolean;
    driver: DbDriverName;
    dialect: DbDialect;
    latencyMs: number;
    checkedAt: string;
    message?: string;
}
