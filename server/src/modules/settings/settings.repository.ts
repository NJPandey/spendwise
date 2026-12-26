import type { AppDatabase } from '../../db/connection.js';
import type { SettingsDTO } from './settings.model.js';

export class SettingsRepository {
    constructor(private readonly db: AppDatabase) {}

    getAllRaw(): Record<string, string> {
        const rows = this.db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
        return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    }

    setMany(entries: Record<string, string>): void {
        const now = new Date().toISOString();
        const stmt = this.db.prepare(`
            INSERT INTO settings (key, value, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
        `);
        this.db.transaction(() => {
            for (const [key, value] of Object.entries(entries)) {
                stmt.run(key, value, now);
            }
        });
    }

    get(): SettingsDTO {
        const raw = this.getAllRaw();
        const currency =
            raw.currency === 'USD' || raw.currency === 'EUR' || raw.currency === 'GBP' ? raw.currency : 'INR';
        const theme = raw.theme === 'light' ? 'light' : 'dark';
        const defaultMonthlyIncome = Number(raw.defaultMonthlyIncome ?? 0);
        const targetSavingsRate = Number(raw.targetSavingsRate ?? 20);
        return {
            currency,
            theme,
            defaultMonthlyIncome: Number.isFinite(defaultMonthlyIncome) && defaultMonthlyIncome >= 0 ? defaultMonthlyIncome : 0,
            targetSavingsRate: Number.isFinite(targetSavingsRate) && targetSavingsRate >= 0 && targetSavingsRate <= 90 ? targetSavingsRate : 20,
        };
    }
}
