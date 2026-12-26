import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { z, type ZodSchema } from 'zod';
import { AppError, ValidationError } from './errors.js';
import { logger } from './logger.js';

export type AsyncRequestHandler = (
    req: Request,
    res: Response,
    next: NextFunction,
) => Promise<unknown> | unknown;

export const asyncHandler =
    (fn: AsyncRequestHandler): RequestHandler =>
    (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };

export function validate<T extends ZodSchema>(
    schema: T,
    source: 'body' | 'query' | 'params' = 'body',
): RequestHandler {
    return (req, res, next) => {
        const result = schema.safeParse(req[source]);
        if (!result.success) {
            return next(
                new ValidationError(
                    'Invalid request data',
                    result.error.issues.map((issue) => ({
                        path: issue.path.join('.'),
                        message: issue.message,
                    })),
                ),
            );
        }
        // Attach validated data safely without breaking Express 5 read-only query getters
        if (source === 'body') {
            req.body = result.data;
        } else {
            res.locals[source] = result.data;
        }
        next();
    };
}

export function getValidated<T>(res: Response, source: 'query' | 'params'): T {
    return res.locals[source] as T;
}

export function sendOk<T>(res: Response, data: T, statusCode = 200, meta?: Record<string, unknown>) {
    if (meta) {
        return res.status(statusCode).json({ data, meta });
    }
    return res.status(statusCode).json({ data });
}

export const paginationQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(25),
});

export function buildPaginationMeta(total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
    };
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
    if (err instanceof AppError) {
        if (err.statusCode >= 500) {
            logger.error('Request failed', {
                method: req.method,
                path: req.originalUrl,
                code: err.code,
                message: err.message,
            });
        }
        return res.status(err.statusCode).json({
            error: {
                code: err.code,
                message: err.message,
                ...(err.details !== undefined ? { details: err.details } : {}),
            },
        });
    }

    // Handle malformed JSON bodies cleanly
    if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
        return res.status(400).json({
            error: {
                code: 'INVALID_JSON',
                message: 'Malformed JSON request body',
            },
        });
    }

    const message = err instanceof Error ? err.message : 'Unexpected server error';
    logger.error('Unhandled error', {
        method: req.method,
        path: req.originalUrl,
        message,
    });

    return res.status(500).json({
        error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected error occurred',
        },
    });
}
