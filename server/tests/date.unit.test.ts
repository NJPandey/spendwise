import { describe, it, expect } from 'vitest';
import {
    clampDayToMonth,
    getDaysInMonth,
    getMonthProgress,
    getRecentMonthKeys,
    isValidDateKey,
    shiftMonthKey,
} from '../src/shared/date.js';

describe('Date helpers unit tests', () => {
    it('handles leap years and month lengths correctly', () => {
        expect(getDaysInMonth('2024-02')).toBe(29);
        expect(getDaysInMonth('2026-02')).toBe(28);
        expect(clampDayToMonth('2026-02', 31)).toBe('2026-02-28');
        expect(clampDayToMonth('2024-02', 31)).toBe('2024-02-29');
    });

    it('validates real calendar dates', () => {
        expect(isValidDateKey('2026-12-31')).toBe(true);
        expect(isValidDateKey('2026-02-29')).toBe(false);
        expect(isValidDateKey('2024-02-29')).toBe(true);
        expect(isValidDateKey('2026-13-01')).toBe(false);
    });

    it('shifts month keys across year boundaries', () => {
        expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
        expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
        expect(getRecentMonthKeys('2026-03', 4)).toEqual(['2025-12', '2026-01', '2026-02', '2026-03']);
    });

    it('computes month progress for past, current, and future months', () => {
        const fakeNow = new Date(2026, 11, 20); // Dec 20, 2026 local
        expect(getMonthProgress('2026-11', fakeNow).isPast).toBe(true);
        expect(getMonthProgress('2027-01', fakeNow).isFuture).toBe(true);
        const cur = getMonthProgress('2026-12', fakeNow);
        expect(cur.isCurrent).toBe(true);
        expect(cur.daysElapsed).toBe(20);
        expect(cur.daysRemaining).toBe(12); // inclusive of Dec 20..31
    });
});
