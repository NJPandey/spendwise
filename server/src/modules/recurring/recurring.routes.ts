import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    createRecurringSchema,
    recurringIdParamSchema,
    updateRecurringSchema,
} from './recurring.model.js';
import type { RecurringService } from './recurring.service.js';

export function createRecurringRouter(service: RecurringService): Router {
    const router = Router();

    router.get(
        '/',
        asyncHandler(async (req, res) => {
            const activeOnly = req.query.activeOnly === 'true';
            sendOk(res, service.list(activeOnly));
        }),
    );

    router.post(
        '/',
        validate(createRecurringSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.create(req.body), 201);
        }),
    );

    router.patch(
        '/:id',
        validate(recurringIdParamSchema, 'params'),
        validate(updateRecurringSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.update(id, req.body));
        }),
    );

    router.delete(
        '/:id',
        validate(recurringIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.delete(id));
        }),
    );

    return router;
}
