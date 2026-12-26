import { Router } from 'express';
import { asyncHandler, sendOk, validate } from '../../shared/http.js';
import { backupPayloadSchema } from './backup.model.js';
import type { BackupService } from './backup.service.js';

export function createBackupRouter(service: BackupService): Router {
    const router = Router();

    router.get(
        '/stats',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.getStats());
        }),
    );

    router.get(
        '/export',
        asyncHandler(async (_req, res) => {
            const payload = service.exportAll();
            sendOk(res, payload);
        }),
    );

    router.post(
        '/import',
        validate(backupPayloadSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.importAll(req.body));
        }),
    );

    router.post(
        '/reset',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.resetAll());
        }),
    );

    router.post(
        '/seed-demo',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.seedDemo());
        }),
    );

    return router;
}
