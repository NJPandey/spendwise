import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from './database.service.js';

/**
 * Annotation-based NestJS controller exposing pluggable database status,
 * health, and schema metadata (credentials are always masked).
 */
@Controller('api/v1/database')
export class DatabaseController {
    constructor(private readonly databaseService: DatabaseService) {}

    @Get('status')
    getStatus() {
        return { data: this.databaseService.getStatus() };
    }

    @Get('health')
    async getHealth() {
        return { data: await this.databaseService.checkHealth() };
    }

    @Get('schema')
    getSchema() {
        return { data: this.databaseService.getSchemaMetadata() };
    }
}
