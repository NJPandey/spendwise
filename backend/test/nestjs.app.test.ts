import 'reflect-metadata';
import { describe, it, expect, afterAll, beforeAll } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule, AppLifecycleService } from '../src/app.module.js';

describe('NestJS AppModule', () => {
    let app: INestApplication;
    let lifecycle: AppLifecycleService;

    beforeAll(async () => {
        const moduleRef = await Test.createTestingModule({
            imports: [AppModule],
        }).compile();

        lifecycle = moduleRef.get(AppLifecycleService);
        app = moduleRef.createNestApplication();
        await app.init();
    });

    afterAll(async () => {
        await app.close();
    });

    it('exposes NestJS service metadata via AppLifecycleService', () => {
        const meta = lifecycle.getMeta();
        expect(meta.service).toBe('spendwise-backend');
        expect(meta.framework).toBe('NestJS');
        expect(meta.multiUserIsolation).toBe(true);
    });

    it('serves GET /api/v1/meta through NestJS MetaController', async () => {
        const res = await request(app.getHttpServer()).get('/api/v1/meta').expect(200);
        expect(res.body.data.framework).toBe('NestJS');
        expect(res.body.data.service).toBe('spendwise-backend');
    });

    it('exports a valid OpenAPI 3.1 spec covering all core modules', async () => {
        const { OPENAPI_SPEC, renderSwaggerUiHtml } = await import('../src/docs/openapi.js');
        expect(OPENAPI_SPEC.openapi).toBe('3.1.0');
        expect(Object.keys(OPENAPI_SPEC.paths).length).toBeGreaterThanOrEqual(40);
        expect(OPENAPI_SPEC.paths['/api/v1/expenses']).toBeDefined();
        expect(OPENAPI_SPEC.paths['/api/v1/forecasts']).toBeDefined();
        expect(OPENAPI_SPEC.paths['/api/v1/events/{id}/budget/{itemId}']).toBeDefined();
        expect(renderSwaggerUiHtml()).toContain('SwaggerUIBundle');
    });
});
