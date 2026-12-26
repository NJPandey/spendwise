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
});
