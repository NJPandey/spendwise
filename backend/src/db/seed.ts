import type { AppDatabase } from './connection.js';
import type { CategoryGroup } from '../shared/types.js';

interface SeedCategory {
    id: string;
    label: string;
    group: CategoryGroup;
    color: string;
    icon: string;
    defaultShare: number;
    isFixed: boolean;
    sortOrder: number;
}

export const SYSTEM_CATEGORIES: SeedCategory[] = [
    // Essentials (Needs) — Harmonized Cobalt/Teal enterprise tones
    { id: 'housing', label: 'Housing & Rent', group: 'essentials', color: '#2563EB', icon: 'Home', defaultShare: 0.24, isFixed: true, sortOrder: 10 },
    { id: 'groceries', label: 'Groceries', group: 'essentials', color: '#0D9488', icon: 'ShoppingCart', defaultShare: 0.08, isFixed: false, sortOrder: 20 },
    { id: 'utilities', label: 'Bills & Utilities', group: 'essentials', color: '#0284C7', icon: 'Receipt', defaultShare: 0.05, isFixed: true, sortOrder: 30 },
    { id: 'transport', label: 'Transport & Fuel', group: 'essentials', color: '#EA580C', icon: 'Car', defaultShare: 0.05, isFixed: false, sortOrder: 40 },
    { id: 'healthcare', label: 'Health & Medical', group: 'essentials', color: '#E11D48', icon: 'HeartPulse', defaultShare: 0.03, isFixed: false, sortOrder: 50 },
    { id: 'insurance', label: 'Insurance', group: 'essentials', color: '#0891B2', icon: 'Shield', defaultShare: 0.02, isFixed: true, sortOrder: 60 },
    { id: 'education', label: 'Education & Learning', group: 'essentials', color: '#4F46E5', icon: 'GraduationCap', defaultShare: 0.01, isFixed: false, sortOrder: 70 },
    { id: 'family', label: 'Family & Household', group: 'essentials', color: '#0F766E', icon: 'Users', defaultShare: 0.02, isFixed: false, sortOrder: 80 },

    // Lifestyle (Wants) — Warm Spendee-inspired jewel tones
    { id: 'dining', label: 'Food & Dining Out', group: 'lifestyle', color: '#F43F5E', icon: 'Utensils', defaultShare: 0.08, isFixed: false, sortOrder: 110 },
    { id: 'shopping', label: 'Shopping & Apparel', group: 'lifestyle', color: '#D97706', icon: 'ShoppingBag', defaultShare: 0.07, isFixed: false, sortOrder: 120 },
    { id: 'entertainment', label: 'Entertainment & Events', group: 'lifestyle', color: '#7C3AED', icon: 'Film', defaultShare: 0.04, isFixed: false, sortOrder: 130 },
    { id: 'subscriptions', label: 'Subscriptions & Apps', group: 'lifestyle', color: '#6366F1', icon: 'Repeat', defaultShare: 0.02, isFixed: true, sortOrder: 140 },
    { id: 'travel', label: 'Travel & Trips', group: 'lifestyle', color: '#0EA5E9', icon: 'Plane', defaultShare: 0.04, isFixed: false, sortOrder: 150 },
    { id: 'personal_care', label: 'Personal Care & Fitness', group: 'lifestyle', color: '#EC4899', icon: 'Sparkles', defaultShare: 0.03, isFixed: false, sortOrder: 160 },
    { id: 'gifts', label: 'Gifts & Donations', group: 'lifestyle', color: '#FB7185', icon: 'Gift', defaultShare: 0.02, isFixed: false, sortOrder: 170 },

    // Financial & Debt
    { id: 'emis', label: 'EMIs & Loans', group: 'financial', color: '#C2410C', icon: 'Landmark', defaultShare: 0, isFixed: true, sortOrder: 210 },
    { id: 'taxes', label: 'Taxes & Fees', group: 'financial', color: '#B45309', icon: 'FileText', defaultShare: 0, isFixed: false, sortOrder: 220 },

    // Savings & Investments — Emerald Growth
    { id: 'savings', label: 'Savings & Emergency', group: 'savings', color: '#10B981', icon: 'PiggyBank', defaultShare: 0.10, isFixed: true, sortOrder: 310 },
    { id: 'investments', label: 'Investments & SIPs', group: 'savings', color: '#059669', icon: 'TrendingUp', defaultShare: 0.10, isFixed: true, sortOrder: 320 },

    // Other
    { id: 'others', label: 'Others / Misc', group: 'other', color: '#64748B', icon: 'MoreHorizontal', defaultShare: 0, isFixed: false, sortOrder: 410 },
];

export const DEFAULT_SETTINGS: Record<string, string> = {
    currency: 'INR',
    theme: 'dark',
    defaultMonthlyIncome: '0',
    targetSavingsRate: '20',
};

export function seedDatabase(db: AppDatabase): void {
    const now = new Date().toISOString();
    db.transaction(() => {
        const insertCat = db.prepare(`
            INSERT OR IGNORE INTO categories (
                id, label, grp, color, icon, default_share, is_fixed, is_system, sort_order, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `);

        for (const cat of SYSTEM_CATEGORIES) {
            insertCat.run(
                cat.id,
                cat.label,
                cat.group,
                cat.color,
                cat.icon,
                cat.defaultShare,
                cat.isFixed ? 1 : 0,
                cat.sortOrder,
                now,
            );
        }

        const insertSetting = db.prepare(`
            INSERT OR IGNORE INTO settings (key, value, updated_at)
            VALUES (?, ?, ?)
        `);

        for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
            insertSetting.run(key, value, now);
        }
    });
}
