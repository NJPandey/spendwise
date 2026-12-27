import { Module, type DynamicModule } from '@nestjs/common';
import type { AppConfig } from '../../config/env.js';
import type { DbClient } from '../../db/database.interface.js';
import { DatabaseController } from './database.controller.js';
import {
    DATABASE_CLIENT_TOKEN,
    DATABASE_CONFIG_TOKEN,
    DatabaseService,
} from './database.service.js';

@Module({
    controllers: [DatabaseController],
    providers: [
        { provide: DATABASE_CONFIG_TOKEN, useValue: null },
        { provide: DATABASE_CLIENT_TOKEN, useValue: null },
        DatabaseService,
    ],
    exports: [DatabaseService],
})
export class DatabaseModule {
    static forRoot(config: AppConfig | null, client: DbClient | null): DynamicModule {
        return {
            module: DatabaseModule,
            controllers: [DatabaseController],
            providers: [
                { provide: DATABASE_CONFIG_TOKEN, useValue: config },
                { provide: DATABASE_CLIENT_TOKEN, useValue: client },
                DatabaseService,
            ],
            exports: [DatabaseService],
        };
    }
}
