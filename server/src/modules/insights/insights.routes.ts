import { Router } from 'express';
import { asyncHandler, getValidated, sendOk, validate } from '../../shared/http.js';
import { insightsQuerySchema } from './insights.model.js';
import type { InsightsService } from './insights.service.js';

export function createInsightsRouter(service: InsightsService): Router {
    const router = Router();

    router.get(
        '/dashboard',
        validate(insightsQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const { month } = getValidated<{ month?: string }>(res, 'query');
            sendOk(res, service.getDashboard(month));
        }),
    );

    router.get(
        '/',
        validate(insightsQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const { month } = getValidated<{ month?: string }>(res, 'query');
            sendOk(res, service.buildInsightsReport(month));
        }),
    );

    router.get(
        '/wallets',
        validate(insightsQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const { month } = getValidated<{ month?: string }>(res, 'query');
            sendOk(res, service.getWalletsSummary(month));
        }),
    );

    router.get(
        '/notifications',
        validate(insightsQuerySchema, 'query'),
        asyncHandler(async (_req, res) => {
            const { month } = getValidated<{ month?: string }>(res, 'query');
            sendOk(res, service.getNotifications(month));
        }),
    );

    return router;
}
