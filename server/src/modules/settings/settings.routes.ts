import { Router } from 'express';
import { asyncHandler, sendOk, validate } from '../../shared/http.js';
import { updateSettingsSchema } from './settings.model.js';
import type { SettingsService } from './settings.service.js';

export function createSettingsRouter(service: SettingsService): Router {
    const router = Router();

    router.get(
        '/',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.get());
        }),
    );

    router.put(
        '/',
        validate(updateSettingsSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.update(req.body));
        }),
    );

    return router;
}
