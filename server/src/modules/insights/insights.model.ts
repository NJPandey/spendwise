import { z } from 'zod';
import { MONTH_KEY_REGEX } from '../../shared/date.js';

export const insightsQuerySchema = z.object({
    month: z.string().regex(MONTH_KEY_REGEX, 'Month must be YYYY-MM').optional(),
});

export interface SavingInsightDTO {
    id: string;
    severity: 'high' | 'medium' | 'opportunity' | 'positive';
    category: string;
    title: string;
    message: string;
    monthlySavingsPotential: number;
    yearlySavingsPotential: number;
    actionLabel: string;
    actionPath: string;
}

export interface MonthlyTrendPointDTO {
    monthKey: string;
    label: string;
    income: number;
    spending: number;
    savings: number;
    total: number;
    planned: number;
}

export interface DashboardSummaryDTO {
    monthKey: string;
    todayKey: string;
    todayTotal: number;
    monthSpending: number;
    monthSavings: number;
    monthAll: number;
    income: number;
    plannedSpending: number;
    plannedSavings: number;
    remainingSpendingBudget: number;
    unallocated: number;
    savingsRatePct: number;
    safeDailySpend: number;
    daysRemaining: number;
    daysElapsed: number;
    daysInMonth: number;
    previousMonthSpending: number;
    momChangePct: number | null;
    allTimeTotal: number;
    projectedMonthEndSpending: number;
    pendingPlannedCount: number;
    pendingPlannedTotal: number;
    topInsight: SavingInsightDTO | null;
    categoryBreakdownMonth: Array<{
        categoryId: string;
        name: string;
        value: number;
        color: string;
        group: string;
        planned: number;
    }>;
    categoryBreakdownAll: Array<{
        categoryId: string;
        name: string;
        value: number;
        color: string;
    }>;
}

export interface InsightsReportDTO {
    monthKey: string;
    healthScore: number;
    healthLabel: 'Excellent' | 'Good' | 'Fair' | 'Needs Attention' | 'Getting Started';
    income: number;
    actualSpending: number;
    actualSavings: number;
    projectedMonthEndSpending: number;
    projectedSurplus: number;
    savingsRatePct: number;
    safeDailySpend: number;
    daysRemaining: number;
    daysElapsed: number;
    daysInMonth: number;
    momChangePct: number | null;
    previousMonthSpending: number;
    recurringMonthlyTotal: number;
    recurringShareOfIncomePct: number;
    rule503020: {
        needs: { actual: number; planned: number; pct: number; targetPct: number };
        wants: { actual: number; planned: number; pct: number; targetPct: number };
        savings: { actual: number; planned: number; pct: number; targetPct: number };
    };
    scoreBreakdown: Array<{ label: string; score: number; max: number; note: string }>;
    tips: SavingInsightDTO[];
    trend: MonthlyTrendPointDTO[];
    trimmableCategories: Array<{
        categoryId: string;
        label: string;
        color: string;
        icon: string;
        actual: number;
        group: string;
    }>;
}

export interface WalletSummaryDTO {
    id: string;
    label: string;
    accent: string;
    spent: number;
    txCount: number;
    sharePct: number;
}

export interface AppNotificationDTO {
    id: string;
    level: 'danger' | 'warning' | 'info' | 'success';
    title: string;
    message: string;
    timestamp: string;
    actionPath: string;
    actionLabel: string;
}
