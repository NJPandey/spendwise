import {
    formatShortMonthLabel,
    getCurrentMonthKey,
    getMonthDateBounds,
    getMonthProgress,
    getRecentMonthKeys,
    getTodayKey,
    shiftMonthKey,
} from '../../shared/date.js';
import { roundMoney } from '../../shared/types.js';
import type { CategoriesService } from '../categories/categories.service.js';
import type { ExpensesRepository } from '../expenses/expenses.repository.js';
import type { PlansService } from '../plans/plans.service.js';
import type { RecurringRepository } from '../recurring/recurring.repository.js';
import type { SettingsRepository } from '../settings/settings.repository.js';
import type {
    AppNotificationDTO,
    DashboardSummaryDTO,
    InsightsReportDTO,
    MonthlyTrendPointDTO,
    SavingInsightDTO,
    WalletSummaryDTO,
} from './insights.model.js';

const LOCALE_MAP: Record<string, string> = {
    INR: 'en-IN',
    USD: 'en-US',
    EUR: 'de-DE',
    GBP: 'en-GB',
};

const formatMoney = (amount: number, currency = 'INR'): string => {
    const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
    return new Intl.NumberFormat(LOCALE_MAP[currency] ?? 'en-IN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(safe);
};

const WALLET_META: Array<{ id: string; label: string; accent: string }> = [
    { id: 'upi', label: 'UPI', accent: '#0D9488' },
    { id: 'card', label: 'Card', accent: '#2563EB' },
    { id: 'netbanking', label: 'Bank', accent: '#4F46E5' },
    { id: 'cash', label: 'Cash', accent: '#D97706' },
    { id: 'wallet', label: 'E-Wallet', accent: '#E11D48' },
];

const computeEffectiveSavings = (income: number, actualSpending: number, actualSavings: number): number =>
    income > 0 ? roundMoney(Math.max(actualSavings, income - actualSpending)) : actualSavings;

const computeSavingsRatePct = (income: number, actualSpending: number, actualSavings: number): number =>
    income > 0 ? roundMoney((computeEffectiveSavings(income, actualSpending, actualSavings) / income) * 100) : 0;

export class InsightsService {
    constructor(
        private readonly expensesRepo: ExpensesRepository,
        private readonly categoriesService: CategoriesService,
        private readonly plansService: PlansService,
        private readonly recurringRepo: RecurringRepository,
        private readonly settingsRepo?: SettingsRepository,
    ) {}

    private money(amount: number): string {
        const currency = this.settingsRepo?.get().currency ?? 'INR';
        return formatMoney(amount, currency);
    }

    private computeProjection(monthKey: string, actualByCat: Map<string, { total: number; fixedTotal: number; variableTotal: number }>) {
        const progress = getMonthProgress(monthKey);
        const allCats = this.categoriesService.listFlat();
        const catGroupMap = new Map(allCats.map((c) => [c.id, c]));

        let fixedSpending = 0;
        let variableSpending = 0;
        for (const [catId, info] of actualByCat.entries()) {
            const cat = catGroupMap.get(catId);
            if (!cat || cat.group === 'savings') continue;
            fixedSpending += info.fixedTotal;
            variableSpending += info.variableTotal;
        }

        const totalSpending = fixedSpending + variableSpending;
        let projected = totalSpending;
        if (progress.isCurrent && progress.daysElapsed > 0) {
            // Only extrapolate variable spending; fixed bills already paid shouldn't multiply!
            projected = fixedSpending + (variableSpending / progress.daysElapsed) * progress.daysInMonth;
        }
        return { progress, projectedMonthEndSpending: roundMoney(projected) };
    }

    getDashboard(monthKeyInput?: string): DashboardSummaryDTO {
        const monthKey = monthKeyInput ?? getCurrentMonthKey();
        const todayKey = getTodayKey();
        const prevMonth = shiftMonthKey(monthKey, -1);

        const plan = this.plansService.getPlan(monthKey);
        const prevPlan = this.plansService.getPlan(prevMonth);
        const actualsByCat = this.expensesRepo.sumByCategoryForMonth(monthKey);
        const { progress, projectedMonthEndSpending } = this.computeProjection(monthKey, actualsByCat);

        const todayTotal = this.expensesRepo.sumByDateRange(todayKey, todayKey);
        const allTimeCats = this.expensesRepo.sumAllTimeByCategory();
        const allTimeTotal = roundMoney(allTimeCats.reduce((s, c) => s + c.total, 0));

        const allCats = this.categoriesService.listFlat();
        const catMap = new Map(allCats.map((c) => [c.id, c]));

        const categoryBreakdownMonth = plan.categoryBudgets
            .filter((b) => b.actual > 0)
            .map((b) => ({
                categoryId: b.categoryId,
                name: b.label,
                value: b.actual,
                color: b.color,
                group: b.group,
                planned: b.planned,
            }))
            .sort((a, b) => b.value - a.value);

        const categoryBreakdownAll = allTimeCats.map((r) => {
            const cat = catMap.get(r.categoryId);
            return {
                categoryId: r.categoryId,
                name: cat?.label ?? r.categoryId,
                value: r.total,
                color: cat?.color ?? '#64748b',
            };
        });

        const previousMonthSpending = prevPlan.totals.actualSpending;
        const momChangePct =
            previousMonthSpending > 0
                ? roundMoney(((plan.totals.actualSpending - previousMonthSpending) / previousMonthSpending) * 100)
                : null;

        const baseBudgetForDaily =
            plan.totals.plannedSpending > 0
                ? plan.totals.plannedSpending
                : plan.income > 0
                    ? Math.max(0, plan.income - plan.savingsTarget)
                    : 0;

        const remainingForDaily = Math.max(0, baseBudgetForDaily - plan.totals.actualSpending);
        const safeDailySpend =
            progress.daysRemaining > 0 && baseBudgetForDaily > 0
                ? roundMoney(remainingForDaily / progress.daysRemaining)
                : 0;

        const savingsRatePct = computeSavingsRatePct(
            plan.income,
            plan.totals.actualSpending,
            plan.totals.actualSavings,
        );

        const pendingItems = plan.plannedItems.filter((i) => !i.completed);
        const insights = this.buildInsightsReport(monthKey, { plan, prevPlan, actualsByCat });

        return {
            monthKey,
            todayKey,
            todayTotal,
            monthSpending: plan.totals.actualSpending,
            monthSavings: plan.totals.actualSavings,
            monthAll: plan.totals.actualAll,
            income: plan.income,
            plannedSpending: plan.totals.plannedSpending,
            plannedSavings: plan.totals.plannedSavings,
            remainingSpendingBudget: roundMoney(baseBudgetForDaily - plan.totals.actualSpending),
            unallocated: plan.totals.unallocated,
            savingsRatePct,
            safeDailySpend,
            daysRemaining: progress.daysRemaining,
            daysElapsed: progress.daysElapsed,
            daysInMonth: progress.daysInMonth,
            previousMonthSpending,
            momChangePct,
            allTimeTotal,
            projectedMonthEndSpending,
            pendingPlannedCount: pendingItems.length,
            pendingPlannedTotal: roundMoney(pendingItems.reduce((s, i) => s + i.amount, 0)),
            topInsight: insights.tips[0] ?? null,
            categoryBreakdownMonth,
            categoryBreakdownAll,
        };
    }

    buildInsightsReport(
        monthKeyInput?: string,
        preloaded?: {
            plan: ReturnType<PlansService['getPlan']>;
            prevPlan: ReturnType<PlansService['getPlan']>;
            actualsByCat: ReturnType<ExpensesRepository['sumByCategoryForMonth']>;
        },
    ): InsightsReportDTO {
        const monthKey = monthKeyInput ?? getCurrentMonthKey();
        const prevMonth = shiftMonthKey(monthKey, -1);

        const plan = preloaded?.plan ?? this.plansService.getPlan(monthKey);
        const prevPlan = preloaded?.prevPlan ?? this.plansService.getPlan(prevMonth);
        const actualsByCat = preloaded?.actualsByCat ?? this.expensesRepo.sumByCategoryForMonth(monthKey);
        const { progress, projectedMonthEndSpending } = this.computeProjection(monthKey, actualsByCat);

        const income = plan.income;
        const actualSpending = plan.totals.actualSpending;
        const actualSavings = plan.totals.actualSavings;
        const previousMonthSpending = prevPlan.totals.actualSpending;
        const momChangePct =
            previousMonthSpending > 0
                ? roundMoney(((actualSpending - previousMonthSpending) / previousMonthSpending) * 100)
                : null;

        // 50/30/20 rollups (financial/debt rolls into needs obligations)
        const groupMap = new Map(plan.groupBreakdown.map((g) => [g.id, g]));
        const needsActual = roundMoney((groupMap.get('essentials')?.actual ?? 0) + (groupMap.get('financial')?.actual ?? 0));
        const needsPlanned = roundMoney((groupMap.get('essentials')?.planned ?? 0) + (groupMap.get('financial')?.planned ?? 0));
        const wantsActual = roundMoney((groupMap.get('lifestyle')?.actual ?? 0) + (groupMap.get('other')?.actual ?? 0));
        const wantsPlanned = roundMoney((groupMap.get('lifestyle')?.planned ?? 0) + (groupMap.get('other')?.planned ?? 0));
        // Effective savings = explicit savings category OR income - spending if income is set
        const effectiveSavings = computeEffectiveSavings(income, actualSpending, actualSavings);
        const savingsPlanned = roundMoney(groupMap.get('savings')?.planned ?? plan.savingsTarget);

        const pctOf = (val: number) => (income > 0 ? roundMoney((val / income) * 100) : 0);

        const savingsRatePct = computeSavingsRatePct(income, actualSpending, actualSavings);
        const projectedSurplus = income > 0 ? roundMoney(income - projectedMonthEndSpending) : 0;

        const baseBudget =
            plan.totals.plannedSpending > 0
                ? plan.totals.plannedSpending
                : income > 0
                    ? Math.max(0, income - plan.savingsTarget)
                    : 0;
        const safeDailySpend =
            progress.daysRemaining > 0 && baseBudget > 0
                ? roundMoney(Math.max(0, baseBudget - actualSpending) / progress.daysRemaining)
                : 0;

        // Recurring commitments
        const activeRecurring = this.recurringRepo.findAll(true);
        const recurringMonthlyTotal = roundMoney(activeRecurring.reduce((s, r) => s + r.amount, 0));
        const recurringShareOfIncomePct = pctOf(recurringMonthlyTotal);

        // Generate concrete, data-driven saving tips
        const tips: SavingInsightDTO[] = [];

        if (income <= 0) {
            tips.push({
                id: 'set-income',
                severity: 'medium',
                category: 'Planning',
                title: 'Add your monthly income to unlock personalized advice',
                message: 'Once we know your monthly income, SpendWise calculates your exact 50/30/20 split, savings rate, and safe daily spend.',
                monthlySavingsPotential: 0,
                yearlySavingsPotential: 0,
                actionLabel: 'Open Monthly Planner',
                actionPath: '/planner',
            });
        }

        if (plan.totals.plannedAll <= 0 && actualSpending > 0) {
            tips.push({
                id: 'create-budget',
                severity: 'medium',
                category: 'Planning',
                title: 'Set category budgets for this month',
                message: 'You have expenses logged without a monthly budget plan. Try Auto-Plan (50/30/20) to get category targets in one click.',
                monthlySavingsPotential: roundMoney(actualSpending * 0.1),
                yearlySavingsPotential: roundMoney(actualSpending * 0.1 * 12),
                actionLabel: 'Plan This Month',
                actionPath: '/planner',
            });
        }

        // Over-budget alerts
        const overBudgetCats = plan.categoryBudgets
            .filter((b) => b.planned > 0 && b.actual > b.planned && b.group !== 'savings')
            .sort((a, b) => (b.actual - b.planned) - (a.actual - a.planned));

        for (const cat of overBudgetCats.slice(0, 3)) {
            const over = roundMoney(cat.actual - cat.planned);
            tips.push({
                id: `over-${cat.categoryId}`,
                severity: 'high',
                category: cat.label,
                title: `${cat.label} is over budget by ${this.money(over)}`,
                message: `You planned ${this.money(cat.planned)} but spent ${this.money(cat.actual)} (${Math.round(cat.utilizationPct)}%). Tightening this back to plan saves ${this.money(over)} every month.`,
                monthlySavingsPotential: over,
                yearlySavingsPotential: roundMoney(over * 12),
                actionLabel: 'Adjust Budget',
                actionPath: '/planner',
            });
        }

        // Near-limit warnings (skip fixed bills & exact 100% paid-in-full caps!)
        const nearLimitCats = plan.categoryBudgets
            .filter(
                (b) =>
                    !b.isFixed &&
                    b.planned > 0 &&
                    b.actual < b.planned &&
                    b.actual / b.planned >= 0.8 &&
                    b.group !== 'savings',
            )
            .sort((a, b) => b.utilizationPct - a.utilizationPct);

        if (nearLimitCats[0] && progress.daysRemaining > 2) {
            const cat = nearLimitCats[0];
            tips.push({
                id: `warn-${cat.categoryId}`,
                severity: 'medium',
                category: cat.label,
                title: `${cat.label} is at ${Math.round(cat.utilizationPct)}% with ${progress.daysRemaining} days left`,
                message: `Only ${this.money(cat.remaining)} remains in your ${cat.label} budget. Pace it to about ${this.money(cat.remaining / progress.daysRemaining)}/day to stay on track.`,
                monthlySavingsPotential: 0,
                yearlySavingsPotential: 0,
                actionLabel: 'View Expenses',
                actionPath: `/expenses?month=${monthKey}&category=${cat.categoryId}`,
            });
        }

        // Wants ratio > 30%
        if (income > 0 && pctOf(wantsActual) > 30) {
            const excess = roundMoney(wantsActual - income * 0.3);
            tips.push({
                id: 'wants-high',
                severity: 'high',
                category: 'Lifestyle (Wants)',
                title: `Lifestyle spending is ${Math.round(pctOf(wantsActual))}% of income (target ≤ 30%)`,
                message: `Bringing Wants down to 30% of your income frees up ${this.money(excess)}/month for savings or debt payoff.`,
                monthlySavingsPotential: excess,
                yearlySavingsPotential: roundMoney(excess * 12),
                actionLabel: 'Review Lifestyle',
                actionPath: `/expenses?month=${monthKey}&group=lifestyle`,
            });
        }

        // Projected overspend
        if (income > 0 && progress.isCurrent && projectedMonthEndSpending > income) {
            const deficit = roundMoney(projectedMonthEndSpending - income);
            tips.push({
                id: 'projected-overspend',
                severity: 'high',
                category: 'Cashflow Pace',
                title: 'Current pace may exceed your monthly income',
                message: `At your current variable spending rate, month-end spending is projected at ${this.money(projectedMonthEndSpending)} — about ${this.money(deficit)} above income.`,
                monthlySavingsPotential: deficit,
                yearlySavingsPotential: roundMoney(deficit * 12),
                actionLabel: 'Tighten Plan',
                actionPath: '/planner',
            });
        }

        // Top trimmable discretionary category opportunity
        const trimmableCategories = plan.categoryBudgets
            .filter((b) => (b.group === 'lifestyle' || b.group === 'other') && b.actual > 0)
            .sort((a, b) => b.actual - a.actual)
            .map((b) => ({
                categoryId: b.categoryId,
                label: b.label,
                color: b.color,
                icon: b.icon,
                actual: b.actual,
                group: b.group,
            }));

        if (trimmableCategories[0] && trimmableCategories[0].actual >= 500) {
            const top = trimmableCategories[0];
            const save20 = roundMoney(top.actual * 0.2);
            tips.push({
                id: `trim-${top.categoryId}`,
                severity: 'opportunity',
                category: top.label,
                title: `Easy win: Trim ${top.label} by 20%`,
                message: `${top.label} is your biggest flexible spend (${this.money(top.actual)}). Cutting just 20% saves ${this.money(save20)}/month (${this.money(save20 * 12)}/year).`,
                monthlySavingsPotential: save20,
                yearlySavingsPotential: roundMoney(save20 * 12),
                actionLabel: 'Simulate Savings',
                actionPath: '/insights',
            });
        }

        // Pending planned bills
        const pendingBills = plan.plannedItems.filter((i) => !i.completed);
        if (pendingBills.length > 0) {
            const pendingSum = roundMoney(pendingBills.reduce((s, i) => s + i.amount, 0));
            tips.push({
                id: 'pending-bills',
                severity: 'medium',
                category: 'Planned Checklist',
                title: `${pendingBills.length} planned bill${pendingBills.length === 1 ? '' : 's'} still pending`,
                message: `Keep ${this.money(pendingSum)} reserved so upcoming bills don't catch your cashflow off guard.`,
                monthlySavingsPotential: 0,
                yearlySavingsPotential: 0,
                actionLabel: 'Open Checklist',
                actionPath: '/planner?tab=bills',
            });
        }

        // Unplanned spend detector
        const unplannedSpendCats = plan.categoryBudgets.filter((b) => b.planned === 0 && b.actual > 0 && b.group !== 'savings');
        if (unplannedSpendCats.length > 0 && plan.totals.plannedAll > 0) {
            const totalUnplanned = roundMoney(unplannedSpendCats.reduce((s, b) => s + b.actual, 0));
            tips.push({
                id: 'unplanned-cats',
                severity: 'opportunity',
                category: 'Budget Coverage',
                title: `${unplannedSpendCats.length} active categor${unplannedSpendCats.length === 1 ? 'y has' : 'ies have'} no budget set`,
                message: `You spent ${this.money(totalUnplanned)} in unplanned categories (${unplannedSpendCats.slice(0, 3).map((c) => c.label).join(', ')}). Adding caps keeps surprises low.`,
                monthlySavingsPotential: 0,
                yearlySavingsPotential: 0,
                actionLabel: 'Add Caps',
                actionPath: '/planner',
            });
        }

        // Recurring burden check
        if (income > 0 && recurringShareOfIncomePct > 55) {
            tips.push({
                id: 'recurring-heavy',
                severity: 'opportunity',
                category: 'Fixed Commitments',
                title: `Fixed recurring items take ${Math.round(recurringShareOfIncomePct)}% of income`,
                message: `Consider auditing subscriptions or renegotiating recurring bills totaling ${this.money(recurringMonthlyTotal)}/month.`,
                monthlySavingsPotential: roundMoney(recurringMonthlyTotal * 0.1),
                yearlySavingsPotential: roundMoney(recurringMonthlyTotal * 0.1 * 12),
                actionLabel: 'Audit Recurring',
                actionPath: '/settings?tab=recurring',
            });
        }

        // Positive reinforcement wins
        if (income > 0 && savingsRatePct >= 20 && projectedMonthEndSpending <= income) {
            tips.push({
                id: 'savings-win',
                severity: 'positive',
                category: 'Savings Goal',
                title: `Strong savings rate: ${Math.round(savingsRatePct)}%`,
                message: `You are hitting the classic 20%+ savings benchmark this month. Consider automating the surplus into an emergency fund or SIP.`,
                monthlySavingsPotential: 0,
                yearlySavingsPotential: 0,
                actionLabel: 'View Plan',
                actionPath: '/planner',
            });
        }

        if (momChangePct !== null && momChangePct <= -5) {
            const saved = roundMoney(previousMonthSpending - actualSpending);
            tips.push({
                id: 'mom-down',
                severity: 'positive',
                category: 'Trend',
                title: `Spending is down ${Math.round(Math.abs(momChangePct))}% vs last month`,
                message: `You've spent ${this.money(saved)} less than ${formatShortMonthLabel(prevMonth)} so far. Keep that momentum going!`,
                monthlySavingsPotential: saved,
                yearlySavingsPotential: roundMoney(saved * 12),
                actionLabel: 'View History',
                actionPath: '/expenses',
            });
        }

        // Compute transparent Financial Health Score (0-100)
        const hasAnyData = income > 0 || actualSpending > 0 || plan.totals.plannedAll > 0;
        const scoreBreakdown: Array<{ label: string; score: number; max: number; note: string }> = [];

        let healthScore = 0;
        if (hasAnyData) {
            // 1. Savings Rate (35 pts)
            const savScore = income > 0 ? Math.min(35, Math.round((Math.max(0, savingsRatePct) / 25) * 35)) : 0;
            scoreBreakdown.push({
                label: 'Savings Rate',
                score: savScore,
                max: 35,
                note: income > 0 ? `${savingsRatePct}% saved (target 20%+)` : 'Add monthly income to score',
            });

            // 2. Budget Adherence (30 pts)
            const budgetedCats = plan.categoryBudgets.filter((b) => b.planned > 0 && b.group !== 'savings');
            let adhScore = 15;
            let adhNote = 'Set budgets to unlock full score';
            if (budgetedCats.length > 0) {
                const onTrack = budgetedCats.filter((b) => b.actual <= b.planned).length;
                adhScore = Math.round((onTrack / budgetedCats.length) * 30);
                adhNote = `${onTrack}/${budgetedCats.length} categories within budget`;
            }
            scoreBreakdown.push({ label: 'Budget Adherence', score: adhScore, max: 30, note: adhNote });

            // 3. Needs/Wants Balance (20 pts)
            let balScore = 0;
            let balNote = 'Add income & expenses to score';
            if (income > 0) {
                const needsOver = Math.max(0, pctOf(needsActual) - 55);
                const wantsOver = Math.max(0, pctOf(wantsActual) - 30);
                balScore = Math.max(0, Math.round(20 - needsOver * 0.5 - wantsOver * 0.8));
                balNote = `Needs ${pctOf(needsActual)}% / Wants ${pctOf(wantsActual)}%`;
            }
            scoreBreakdown.push({ label: '50/30/20 Balance', score: balScore, max: 20, note: balNote });

            // 4. Planning Discipline (15 pts)
            let planScore = 0;
            if (income > 0) planScore += 5;
            if (plan.totals.plannedAll > 0) planScore += 5;
            if (plan.plannedItems.length > 0 || activeRecurring.length > 0) planScore += 5;
            scoreBreakdown.push({
                label: 'Planning Habits',
                score: planScore,
                max: 15,
                note: `${planScore}/15 (income, budgets, checklist)`,
            });

            healthScore = savScore + adhScore + balScore + planScore;
        }

        let healthLabel: InsightsReportDTO['healthLabel'] = 'Getting Started';
        if (hasAnyData) {
            if (healthScore >= 85) healthLabel = 'Excellent';
            else if (healthScore >= 70) healthLabel = 'Good';
            else if (healthScore >= 50) healthLabel = 'Fair';
            else healthLabel = 'Needs Attention';
        }

        // 6-month trend using single SQL GROUP BY query
        const trendKeys = getRecentMonthKeys(monthKey, 6);
        const trendAgg = this.expensesRepo.sumByMonthRange(trendKeys[0]!, trendKeys[trendKeys.length - 1]!);
        const trend: MonthlyTrendPointDTO[] = trendKeys.map((mk) => {
            const p = mk === monthKey ? plan : mk === prevMonth ? prevPlan : this.plansService.getPlan(mk);
            const agg = trendAgg.get(mk);
            const spending = agg ? roundMoney(agg.needsTotal + agg.wantsTotal + agg.debtTotal + (agg.total - agg.needsTotal - agg.wantsTotal - agg.debtTotal - agg.savingsTotal)) : 0;
            const savings = agg ? agg.savingsTotal : 0;
            return {
                monthKey: mk,
                label: formatShortMonthLabel(mk),
                income: p.income,
                spending: roundMoney(spending),
                savings: roundMoney(savings),
                total: agg?.total ?? 0,
                planned: p.totals.plannedSpending,
            };
        });

        // Sort tips by severity priority
        const severityOrder = { high: 0, medium: 1, opportunity: 2, positive: 3 };
        tips.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

        return {
            monthKey,
            healthScore,
            healthLabel,
            income,
            actualSpending,
            actualSavings,
            projectedMonthEndSpending,
            projectedSurplus,
            savingsRatePct,
            safeDailySpend,
            daysRemaining: progress.daysRemaining,
            daysElapsed: progress.daysElapsed,
            daysInMonth: progress.daysInMonth,
            momChangePct,
            previousMonthSpending,
            recurringMonthlyTotal,
            recurringShareOfIncomePct,
            rule503020: {
                needs: { actual: needsActual, planned: needsPlanned, pct: pctOf(needsActual), targetPct: 50 },
                wants: { actual: wantsActual, planned: wantsPlanned, pct: pctOf(wantsActual), targetPct: 30 },
                savings: { actual: effectiveSavings, planned: savingsPlanned, pct: pctOf(effectiveSavings), targetPct: 20 },
            },
            scoreBreakdown,
            tips,
            trend,
            trimmableCategories,
        };
    }

    // Small helper to verify date bounds in tests if needed
    getBounds(monthKey: string) {
        return getMonthDateBounds(monthKey);
    }

    getWalletsSummary(monthKeyInput?: string): WalletSummaryDTO[] {
        const monthKey = monthKeyInput ?? getCurrentMonthKey();
        const rows = this.expensesRepo.sumByPaymentModeForMonth(monthKey);
        const byMode = new Map(rows.map((r) => [r.paymentMode as string, r]));
        const grandTotal = rows.reduce((s, r) => s + r.total, 0);

        return WALLET_META.map((w) => {
            const found = byMode.get(w.id);
            const spent = found?.total ?? 0;
            return {
                id: w.id,
                label: w.label,
                accent: w.accent,
                spent: roundMoney(spent),
                txCount: found?.count ?? 0,
                sharePct: grandTotal > 0 ? roundMoney((spent / grandTotal) * 100) : 0,
            };
        });
    }

    getNotifications(monthKeyInput?: string): AppNotificationDTO[] {
        const monthKey = monthKeyInput ?? getCurrentMonthKey();
        const todayKey = getTodayKey();
        const nowIso = new Date().toISOString();
        const plan = this.plansService.getPlan(monthKey);
        const alerts: AppNotificationDTO[] = [];

        // Upcoming / overdue planned bills
        for (const item of plan.plannedItems.filter((i) => !i.completed)) {
            if (!item.dueDate) continue;
            const daysDiff = Math.round(
                (Date.parse(`${item.dueDate}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / 86_400_000,
            );
            if (daysDiff < 0) {
                alerts.push({
                    id: `bill-overdue-${item.id}`,
                    level: 'danger',
                    title: `Overdue: ${item.title}`,
                    message: `${this.money(item.amount)} was due on ${item.dueDate}. Tap to mark paid.`,
                    timestamp: nowIso,
                    actionPath: '/planner?tab=bills',
                    actionLabel: 'Open Bills',
                });
            } else if (daysDiff === 0) {
                alerts.push({
                    id: `bill-today-${item.id}`,
                    level: 'warning',
                    title: `Due today: ${item.title}`,
                    message: `Reserve ${this.money(item.amount)} (${item.categoryLabel}) today.`,
                    timestamp: nowIso,
                    actionPath: '/planner?tab=bills',
                    actionLabel: 'Mark Paid',
                });
            } else if (daysDiff <= 4) {
                alerts.push({
                    id: `bill-soon-${item.id}`,
                    level: 'info',
                    title: `Due in ${daysDiff}d: ${item.title}`,
                    message: `${this.money(item.amount)} upcoming on ${item.dueDate}.`,
                    timestamp: nowIso,
                    actionPath: '/planner?tab=bills',
                    actionLabel: 'View Plan',
                });
            }
        }

        // Spendee-style 75% / 90% / 100%+ category threshold alerts (fixed bills alert only when exceeded)
        for (const row of plan.categoryBudgets) {
            if (row.planned <= 0 || row.group === 'savings') continue;
            const ratio = row.actual / row.planned;
            if (ratio > 1) {
                alerts.push({
                    id: `cap-100-${monthKey}-${row.categoryId}`,
                    level: 'danger',
                    title: `${row.label} exceeded budget`,
                    message: `Spent ${this.money(row.actual)} of ${this.money(row.planned)} (${Math.round(row.utilizationPct)}%).`,
                    timestamp: nowIso,
                    actionPath: `/expenses?month=${monthKey}&category=${row.categoryId}`,
                    actionLabel: 'Review',
                });
            } else if (!row.isFixed && ratio >= 0.9) {
                alerts.push({
                    id: `cap-90-${monthKey}-${row.categoryId}`,
                    level: 'warning',
                    title: `${row.label} reached ${Math.round(ratio * 100)}%`,
                    message: `Only ${this.money(row.remaining)} left in this month's cap.`,
                    timestamp: nowIso,
                    actionPath: `/planner`,
                    actionLabel: 'Adjust',
                });
            } else if (!row.isFixed && ratio >= 0.75) {
                alerts.push({
                    id: `cap-75-${monthKey}-${row.categoryId}`,
                    level: 'info',
                    title: `${row.label} at ${Math.round(ratio * 100)}%`,
                    message: `${this.money(row.remaining)} remaining for the month.`,
                    timestamp: nowIso,
                    actionPath: `/planner`,
                    actionLabel: 'View Budget',
                });
            }
        }

        // Positive savings milestone
        if (plan.totals.plannedSavings > 0 && plan.totals.actualSavings >= plan.totals.plannedSavings) {
            alerts.push({
                id: `win-savings-${monthKey}`,
                level: 'success',
                title: 'Savings goal hit!',
                message: `You saved ${this.money(plan.totals.actualSavings)} against your ${this.money(plan.totals.plannedSavings)} target.`,
                timestamp: nowIso,
                actionPath: '/insights',
                actionLabel: 'View Insights',
            });
        }

        const order = { danger: 0, warning: 1, info: 2, success: 3 };
        return alerts.sort((a, b) => order[a.level] - order[b.level]).slice(0, 12);
    }
}
