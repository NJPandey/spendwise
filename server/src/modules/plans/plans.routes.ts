import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    autoPlanSchema,
    createPlannedItemSchema,
    itemParamSchema,
    markPaidSchema,
    monthKeyParamSchema,
    updatePlannedItemSchema,
    upsertPlanSchema,
} from './plans.model.js';
import type { PlansService } from './plans.service.js';

export function createPlansRouter(service: PlansService): Router {
    const router = Router();

    router.get(
        '/:monthKey',
        validate(monthKeyParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.getPlan(monthKey));
        }),
    );

    router.put(
        '/:monthKey',
        validate(monthKeyParamSchema, 'params'),
        validate(upsertPlanSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.upsertPlan(monthKey, req.body));
        }),
    );

    router.post(
        '/:monthKey/auto-plan',
        validate(monthKeyParamSchema, 'params'),
        validate(autoPlanSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.autoPlan(monthKey, req.body));
        }),
    );

    router.post(
        '/:monthKey/copy-previous',
        validate(monthKeyParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.copyFromPrevious(monthKey));
        }),
    );

    router.post(
        '/:monthKey/apply-recurring',
        validate(monthKeyParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.applyRecurringTemplates(monthKey));
        }),
    );

    router.post(
        '/:monthKey/items',
        validate(monthKeyParamSchema, 'params'),
        validate(createPlannedItemSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { monthKey } = getValidated<{ monthKey: string }>(res, 'params');
            sendOk(res, service.addPlannedItem(monthKey, req.body), 201);
        }),
    );

    router.patch(
        '/:monthKey/items/:itemId',
        validate(itemParamSchema, 'params'),
        validate(updatePlannedItemSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { monthKey, itemId } = getValidated<{ monthKey: string; itemId: string }>(res, 'params');
            sendOk(res, service.updatePlannedItem(monthKey, itemId, req.body));
        }),
    );

    router.post(
        '/:monthKey/items/:itemId/mark-paid',
        validate(itemParamSchema, 'params'),
        validate(markPaidSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { monthKey, itemId } = getValidated<{ monthKey: string; itemId: string }>(res, 'params');
            sendOk(res, service.markItemPaid(monthKey, itemId, req.body));
        }),
    );

    router.delete(
        '/:monthKey/items/:itemId',
        validate(itemParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { monthKey, itemId } = getValidated<{ monthKey: string; itemId: string }>(res, 'params');
            sendOk(res, service.deletePlannedItem(monthKey, itemId));
        }),
    );

    return router;
}
