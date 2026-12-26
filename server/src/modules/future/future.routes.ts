import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    convertFutureSchema,
    copyToBudgetSchema,
    createFutureExpenseSchema,
    futureIdParamSchema,
    listFutureQuerySchema,
    updateFutureExpenseSchema,
    type ListFutureQuery,
} from './future.model.js';
import type { FutureService } from './future.service.js';

export function createFutureRouter(service: FutureService): Router {
    const router = Router();

    router.get(
        '/forecast',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.getForecast());
        }),
    );

    router.get(
        '/',
        validate(listFutureQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const query = getValidated<ListFutureQuery>(res, 'query');
            sendOk(res, service.list(query));
        }),
    );

    router.get(
        '/:id',
        validate(futureIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.getById(id));
        }),
    );

    router.post(
        '/',
        validate(createFutureExpenseSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.create(req.body), 201);
        }),
    );

    router.patch(
        '/:id',
        validate(futureIdParamSchema, 'params'),
        validate(updateFutureExpenseSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.update(id, req.body));
        }),
    );

    router.post(
        '/:id/convert',
        validate(futureIdParamSchema, 'params'),
        validate(convertFutureSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.convertToExpense(id, req.body), 201);
        }),
    );

    router.post(
        '/copy-to-budget',
        validate(copyToBudgetSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.copyToBudget(req.body.monthKey));
        }),
    );

    router.delete(
        '/:id',
        validate(futureIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.delete(id));
        }),
    );

    return router;
}
