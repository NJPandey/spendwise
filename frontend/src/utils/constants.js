export const CATEGORY_GROUPS = {
    essentials: {
        id: 'essentials',
        label: 'Essentials (Needs)',
        shortLabel: 'Needs',
        description: 'Rent, groceries, bills, transport, health & core living costs',
        targetRatio: 0.50,
        color: '#3b82f6',
    },
    lifestyle: {
        id: 'lifestyle',
        label: 'Lifestyle (Wants)',
        shortLabel: 'Wants',
        description: 'Dining out, shopping, entertainment, subscriptions & travel',
        targetRatio: 0.30,
        color: '#a855f7',
    },
    financial: {
        id: 'financial',
        label: 'Financial & Debt',
        shortLabel: 'Debt/Fees',
        description: 'EMIs, loan repayments, credit card interest & taxes',
        targetRatio: 0.0, // Counted toward Needs/obligations in 50/30/20
        color: '#f97316',
    },
    savings: {
        id: 'savings',
        label: 'Savings & Investments',
        shortLabel: 'Savings',
        description: 'Emergency fund, SIPs, mutual funds, FD & long-term wealth',
        targetRatio: 0.20,
        color: '#10b981',
    },
    other: {
        id: 'other',
        label: 'Other / Misc',
        shortLabel: 'Other',
        description: 'One-off or miscellaneous expenses',
        targetRatio: 0.0,
        color: '#64748b',
    },
};

export const GROUP_ORDER = ['essentials', 'lifestyle', 'financial', 'savings', 'other'];

export const DEFAULT_CATEGORIES = [
    // Essentials (Needs)
    { id: 'housing', label: 'Housing & Rent', group: 'essentials', color: '#2563eb', icon: 'Home', defaultShare: 0.24, isFixed: true },
    { id: 'groceries', label: 'Groceries', group: 'essentials', color: '#16a34a', icon: 'ShoppingCart', defaultShare: 0.08, isFixed: false },
    { id: 'utilities', label: 'Bills & Utilities', group: 'essentials', color: '#0ea5e9', icon: 'Receipt', defaultShare: 0.05, isFixed: true },
    { id: 'transport', label: 'Transport & Fuel', group: 'essentials', color: '#f97316', icon: 'Car', defaultShare: 0.05, isFixed: false },
    { id: 'healthcare', label: 'Health & Medical', group: 'essentials', color: '#ec4899', icon: 'HeartPulse', defaultShare: 0.03, isFixed: false },
    { id: 'insurance', label: 'Insurance', group: 'essentials', color: '#06b6d4', icon: 'Shield', defaultShare: 0.02, isFixed: true },
    { id: 'education', label: 'Education & Learning', group: 'essentials', color: '#6366f1', icon: 'GraduationCap', defaultShare: 0.02, isFixed: false },
    { id: 'family', label: 'Family & Household', group: 'essentials', color: '#14b8a6', icon: 'Users', defaultShare: 0.03, isFixed: false },

    // Lifestyle (Wants)
    { id: 'dining', label: 'Food & Dining Out', group: 'lifestyle', color: '#ef4444', icon: 'Utensils', defaultShare: 0.07, isFixed: false },
    { id: 'shopping', label: 'Shopping & Apparel', group: 'lifestyle', color: '#eab308', icon: 'ShoppingBag', defaultShare: 0.06, isFixed: false },
    { id: 'entertainment', label: 'Entertainment & Events', group: 'lifestyle', color: '#8b5cf6', icon: 'Film', defaultShare: 0.04, isFixed: false },
    { id: 'subscriptions', label: 'Subscriptions & Apps', group: 'lifestyle', color: '#c084fc', icon: 'Repeat', defaultShare: 0.02, isFixed: true },
    { id: 'travel', label: 'Travel & Trips', group: 'lifestyle', color: '#0284c7', icon: 'Plane', defaultShare: 0.04, isFixed: false },
    { id: 'personal_care', label: 'Personal Care & Fitness', group: 'lifestyle', color: '#f43f5e', icon: 'Sparkles', defaultShare: 0.03, isFixed: false },
    { id: 'gifts', label: 'Gifts & Donations', group: 'lifestyle', color: '#fb7185', icon: 'Gift', defaultShare: 0.02, isFixed: false },

    // Financial & Debt
    { id: 'emis', label: 'EMIs & Loans', group: 'financial', color: '#ea580c', icon: 'Landmark', defaultShare: 0.0, isFixed: true },
    { id: 'taxes', label: 'Taxes & Fees', group: 'financial', color: '#d97706', icon: 'FileText', defaultShare: 0.0, isFixed: false },

    // Savings & Investments
    { id: 'savings', label: 'Savings & Emergency', group: 'savings', color: '#10b981', icon: 'PiggyBank', defaultShare: 0.10, isFixed: true },
    { id: 'investments', label: 'Investments & SIPs', group: 'savings', color: '#059669', icon: 'TrendingUp', defaultShare: 0.10, isFixed: true },

    // Other
    { id: 'others', label: 'Others / Misc', group: 'other', color: '#64748b', icon: 'MoreHorizontal', defaultShare: 0.0, isFixed: false },
];

// Backward compatibility for legacy expense category IDs from v1
export const LEGACY_CATEGORY_MAP = {
    food: 'dining',
    bills: 'utilities',
    health: 'healthcare',
};

export const normalizeCategoryId = (categoryId) => {
    if (!categoryId) return 'others';
    const key = String(categoryId).toLowerCase();
    return LEGACY_CATEGORY_MAP[key] || key;
};

// Keep backwards-compatible map object for quick lookup
export const CATEGORIES = DEFAULT_CATEGORIES.reduce((acc, cat) => {
    acc[cat.id.toUpperCase()] = cat;
    return acc;
}, {});

export const ICON_OPTIONS = [
    'Home', 'ShoppingCart', 'Receipt', 'Car', 'HeartPulse', 'Shield',
    'GraduationCap', 'Users', 'Utensils', 'ShoppingBag', 'Film', 'Repeat',
    'Plane', 'Sparkles', 'Gift', 'Landmark', 'FileText', 'PiggyBank',
    'TrendingUp', 'Coffee', 'Smartphone', 'Wifi', 'Zap', 'Briefcase',
    'Baby', 'Dog', 'Dumbbell', 'Music', 'Book', 'Wrench', 'MoreHorizontal',
];

export const COLOR_OPTIONS = [
    '#3b82f6', '#2563eb', '#0ea5e9', '#06b6d4', '#14b8a6', '#10b981',
    '#16a34a', '#84cc16', '#eab308', '#f59e0b', '#f97316', '#ea580c',
    '#ef4444', '#f43f5e', '#ec4899', '#a855f7', '#8b5cf6', '#6366f1',
    '#64748b',
];

export const PAYMENT_MODES = [
    { id: 'upi', label: 'UPI' },
    { id: 'card', label: 'Card' },
    { id: 'netbanking', label: 'Net Banking' },
    { id: 'cash', label: 'Cash' },
    { id: 'wallet', label: 'Wallet' },
];

export const CURRENCIES = [
    { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'INR (₹)' },
    { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD ($)' },
    { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'EUR (€)' },
    { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
];

export const DB_NAME = 'expense-tracker-db';
export const DB_VERSION = 2;
export const STORE_NAME = 'expenses';
export const PLANS_STORE = 'monthlyPlans';
export const RECURRING_STORE = 'recurringItems';
export const CUSTOM_CATEGORIES_STORE = 'customCategories';
export const SETTINGS_STORE = 'settings';
