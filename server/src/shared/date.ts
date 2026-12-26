/**
 * Timezone-safe date helpers operating strictly on calendar strings:
 * - DateKey: 'YYYY-MM-DD'
 * - MonthKey: 'YYYY-MM'
 */

export const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function getTodayKey(now: Date = new Date()): string {
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentMonthKey(now: Date = new Date()): string {
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function getMonthKeyFromDate(dateKey: string): string {
    return dateKey.slice(0, 7);
}

export function isValidDateKey(value: string): boolean {
    if (!DATE_KEY_REGEX.test(value)) return false;
    const [y, m, d] = value.split('-').map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getDaysInMonth(monthKey: string): number {
    const [y, m] = monthKey.split('-').map(Number);
    if (!y || !m) return 30;
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function shiftMonthKey(monthKey: string, delta: number): string {
    const [y, m] = monthKey.split('-').map(Number);
    if (!y || !m) return monthKey;
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function getMonthDateBounds(monthKey: string): { start: string; end: string } {
    const days = getDaysInMonth(monthKey);
    return {
        start: `${monthKey}-01`,
        end: `${monthKey}-${pad2(days)}`,
    };
}

export function clampDayToMonth(monthKey: string, dayOfMonth: number): string {
    const days = getDaysInMonth(monthKey);
    const clamped = Math.max(1, Math.min(days, Math.round(dayOfMonth)));
    return `${monthKey}-${pad2(clamped)}`;
}

export function getMonthProgress(monthKey: string, now: Date = new Date()) {
    const daysInMonth = getDaysInMonth(monthKey);
    const currentMonth = getCurrentMonthKey(now);

    if (monthKey < currentMonth) {
        return {
            daysInMonth,
            daysElapsed: daysInMonth,
            daysRemaining: 0,
            isPast: true,
            isCurrent: false,
            isFuture: false,
        };
    }
    if (monthKey > currentMonth) {
        return {
            daysInMonth,
            daysElapsed: 0,
            daysRemaining: daysInMonth,
            isPast: false,
            isCurrent: false,
            isFuture: true,
        };
    }
    const day = now.getDate();
    return {
        daysInMonth,
        daysElapsed: day,
        daysRemaining: Math.max(1, daysInMonth - day + 1), // inclusive of today
        isPast: false,
        isCurrent: true,
        isFuture: false,
    };
}

export function getRecentMonthKeys(endMonthKey: string, count: number): string[] {
    const keys: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
        keys.push(shiftMonthKey(endMonthKey, -i));
    }
    return keys;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortMonthLabel(monthKey: string): string {
    const [y, m] = monthKey.split('-').map(Number);
    if (!y || !m) return monthKey;
    return `${MONTH_NAMES[m - 1] ?? m} ${String(y).slice(2)}`;
}
