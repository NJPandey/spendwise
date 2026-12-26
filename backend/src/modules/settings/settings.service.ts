import type { SettingsDTO, UpdateSettingsInput } from './settings.model.js';
import type { SettingsRepository } from './settings.repository.js';

export class SettingsService {
    constructor(private readonly repo: SettingsRepository) {}

    get(): SettingsDTO {
        return this.repo.get();
    }

    update(input: UpdateSettingsInput): SettingsDTO {
        const entries: Record<string, string> = {};
        if (input.currency !== undefined) entries.currency = input.currency;
        if (input.theme !== undefined) entries.theme = input.theme;
        if (input.defaultMonthlyIncome !== undefined) {
            entries.defaultMonthlyIncome = String(input.defaultMonthlyIncome);
        }
        if (input.targetSavingsRate !== undefined) {
            entries.targetSavingsRate = String(input.targetSavingsRate);
        }
        if (Object.keys(entries).length > 0) {
            this.repo.setMany(entries);
        }
        return this.repo.get();
    }
}
