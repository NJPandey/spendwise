import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    bulkImportExpensesSchema,
    createExpenseSchema,
    expenseIdParamSchema,
    listExpensesQuerySchema,
    updateExpenseSchema,
    type ListExpensesQuery,
} from './expenses.model.js';
import type { ExpensesService } from './expenses.service.js';

export function createExpensesRouter(service: ExpensesService): Router {
    const router = Router();

    router.get(
        '/',
        validate(listExpensesQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const query = getValidated<ListExpensesQuery>(res, 'query');
            const result = service.list(query);
            sendOk(res, result.data, 200, result.meta);
        }),
    );

    router.get(
        '/export/csv',
        validate(listExpensesQuerySchema.partial(), 'query'),
        asyncHandler(async (_req, res) => {
            const query = getValidated<Partial<ListExpensesQuery>>(res, 'query');
            const csv = service.exportCsv(query);
            const filename = query.month ? `expenses_${query.month}.csv` : 'expenses_all.csv';
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.status(200).send(csv);
        }),
    );

    router.post(
        '/import/bulk',
        validate(bulkImportExpensesSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.importBulk(req.body), 201);
        }),
    );

    router.get(
        '/:id',
        validate(expenseIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.getById(id));
        }),
    );

    router.post(
        '/',
        validate(createExpenseSchema, 'body'),
        asyncHandler(async (req, res) => {
            sendOk(res, service.create(req.body), 201);
        }),
    );

    router.patch(
        '/:id',
        validate(expenseIdParamSchema, 'params'),
        validate(updateExpenseSchema, 'body'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.update(id, req.body));
        }),
    );

    router.delete(
        '/:id',
        validate(expenseIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.delete(id));
        }),
    );

    return router;
}
