export type CategoryGroup = 'essentials' | 'lifestyle' | 'financial' | 'savings' | 'other';
export type PaymentMode = 'upi' | 'card' | 'netbanking' | 'cash' | 'wallet';

export const CATEGORY_GROUPS: Record<
    CategoryGroup,
    { id: CategoryGroup; label: string; shortLabel: string; description: string; targetRatio: number; color: string }
> = {
    essentials: {
        id: 'essentials',
        label: 'Essentials (Needs)',
        shortLabel: 'Needs',
        description: 'Rent, groceries, bills, transport, health & core living costs',
        targetRatio: 0.5,
        color: '#3b82f6',
    },
    lifestyle: {
        id: 'lifestyle',
        label: 'Lifestyle (Wants)',
        shortLabel: 'Wants',
        description: 'Dining out, shopping, entertainment, subscriptions & travel',
        targetRatio: 0.3,
        color: '#a855f7',
    },
    financial: {
        id: 'financial',
        label: 'Financial & Debt',
        shortLabel: 'Debt/Fees',
        description: 'EMIs, loan repayments, credit card interest & taxes',
        targetRatio: 0,
        color: '#f97316',
    },
    savings: {
        id: 'savings',
        label: 'Savings & Investments',
        shortLabel: 'Savings',
        description: 'Emergency fund, SIPs, mutual funds, FD & long-term wealth',
        targetRatio: 0.2,
        color: '#10b981',
    },
    other: {
        id: 'other',
        label: 'Other / Misc',
        shortLabel: 'Other',
        description: 'One-off or miscellaneous expenses',
        targetRatio: 0,
        color: '#64748b',
    },
};

export const GROUP_ORDER: CategoryGroup[] = ['essentials', 'lifestyle', 'financial', 'savings', 'other'];

export const PAYMENT_MODES: Array<{ id: PaymentMode; label: string }> = [
    { id: 'upi', label: 'UPI' },
    { id: 'card', label: 'Card' },
    { id: 'netbanking', label: 'Net Banking' },
    { id: 'cash', label: 'Cash' },
    { id: 'wallet', label: 'Wallet' },
];

export const LEGACY_CATEGORY_MAP: Record<string, string> = {
    food: 'dining',
    bills: 'utilities',
    health: 'healthcare',
};

export function normalizeCategoryId(raw: string): string {
    const key = raw.trim().toLowerCase();
    return LEGACY_CATEGORY_MAP[key] ?? key;
}

export const roundMoney = (val: number): number => Math.round(val * 100) / 100;
