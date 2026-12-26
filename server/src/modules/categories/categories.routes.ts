import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import {
    categoryIdParamSchema,
    createCategorySchema,
    updateCategorySchema,
} from './categories.model.js';
import type { CategoriesService } from './categories.service.js';

export function createCategoriesRouter(service: CategoriesService): Router {
    const router = Router();

    router.get(
        '/',
        asyncHandler(async (_req, res) => {
            sendOk(res, service.list());
        }),
    );

    router.get(
        '/:id',
        validate(categoryIdParamSchema, 'params'),
        asyncHandler(async (_req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.getById(id));
        }),
    );

    router.post(
        '/',
        validate(createCategorySchema, 'body'),
        asyncHandler(async (req, res) => {
            const created = service.create(req.body);
            sendOk(res, created, 201);
        }),
    );

    router.patch(
        '/:id',
        validate(categoryIdParamSchema, 'params'),
        validate(updateCategorySchema, 'body'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            sendOk(res, service.update(id, req.body));
        }),
    );

    router.delete(
        '/:id',
        validate(categoryIdParamSchema, 'params'),
        asyncHandler(async (req, res) => {
            const { id } = getValidated<{ id: string }>(res, 'params');
            const reassign = req.query.reassign !== 'false';
            sendOk(res, service.delete(id, reassign));
        }),
    );

    return router;
}
