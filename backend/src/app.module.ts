import 'reflect-metadata';
import { Controller, Get, Inject, Injectable, Module, type OnModuleDestroy } from '@nestjs/common';
import type { AppDatabase } from './db/connection.js';
import type { AppConfig } from './config/env.js';

export const APP_RUNTIME_TOKEN = Symbol('APP_RUNTIME_TOKEN');

export interface AppRuntimeContext {
    config: AppConfig;
    dbs: AppDatabase[];
    closeUserWorkspaces: () => void;
}

@Injectable()
export class AppLifecycleService implements OnModuleDestroy {
    constructor(
        @Inject(APP_RUNTIME_TOKEN) private readonly runtime: AppRuntimeContext | null,
    ) {}

    getMeta() {
        return {
            service: 'spendwise-backend',
            framework: 'NestJS',
            version: '2.1.0',
            uptimeSeconds: Math.round(process.uptime()),
            timestamp: new Date().toISOString(),
            multiUserIsolation: true,
        };
    }

    onModuleDestroy() {
        if (!this.runtime) return;
        this.runtime.closeUserWorkspaces();
        for (const handle of this.runtime.dbs) {
            try {
                handle.close();
            } catch {
                // ignore close errors during shutdown
            }
        }
    }
}

@Controller('api/v1/meta')
export class MetaController {
    constructor(private readonly lifecycle: AppLifecycleService) {}

    @Get()
    getMeta() {
        return { data: this.lifecycle.getMeta() };
    }
}

export function createAppModule(runtime: AppRuntimeContext | null = null) {
    @Module({
        controllers: [MetaController],
        providers: [
            {
                provide: APP_RUNTIME_TOKEN,
                useValue: runtime,
            },
            AppLifecycleService,
        ],
        exports: [AppLifecycleService],
    })
    class SpendWiseAppModule {}

    return SpendWiseAppModule;
}

@Module({
    controllers: [MetaController],
    providers: [
        {
            provide: APP_RUNTIME_TOKEN,
            useValue: null,
        },
        AppLifecycleService,
    ],
    exports: [AppLifecycleService],
})
export class AppModule {}
