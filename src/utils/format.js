import { format, parseISO } from 'date-fns';

const LOCALE_MAP = {
    INR: 'en-IN',
    USD: 'en-US',
    EUR: 'de-DE',
    GBP: 'en-GB',
};

export const formatCurrency = (amount, currency = 'INR') => {
    const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    return new Intl.NumberFormat(LOCALE_MAP[currency] || 'en-IN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(safe);
};

export const formatDate = (dateString, formatStr = 'dd MMM yyyy') => {
    if (!dateString) return '';
    try {
        return format(parseISO(dateString), formatStr);
    } catch {
        return dateString;
    }
};

export const getTodayKey = (now = new Date()) => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

export const getCurrentMonthKey = (now = new Date()) => getTodayKey(now).slice(0, 7);

export const shiftMonthKey = (monthKey, delta) => {
    const [y, m] = monthKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
};

export const formatMonthLabel = (monthKey) => {
    if (!monthKey) return '';
    try {
        return format(parseISO(`${monthKey}-01`), 'MMMM yyyy');
    } catch {
        return monthKey;
    }
};

export const formatCompactCurrency = (amount, currency = 'INR') => {
    const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
    return new Intl.NumberFormat(LOCALE_MAP[currency] || 'en-IN', {
        style: 'currency',
        currency,
        notation: 'compact',
        maximumFractionDigits: 1,
    }).format(safe);
};
