import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    Plus,
    ChevronRight,
    Smartphone,
    CreditCard,
    Landmark,
    Banknote,
    Wallet,
    Sparkles,
    TrendingDown,
    TrendingUp,
    UserPlus,
    AlertTriangle,
    RefreshCw,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import LiquidProgress from '../components/ui/LiquidProgress';
import MonthSelector from '../components/MonthSelector';
import CategoryBadge from '../components/CategoryBadge';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { formatDate, getCurrentMonthKey } from '../utils/format';
import { cn } from '../utils/cn';

const WALLET_ICONS = {
    upi: Smartphone,
    card: CreditCard,
    netbanking: Landmark,
    cash: Banknote,
    wallet: Wallet,
};

const DashboardSkeleton = () => (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading overview">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-2">
                <div className="h-8 w-40 rounded-xl bg-field" />
                <div className="h-4 w-64 rounded-lg bg-field" />
            </div>
            <div className="h-10 w-44 rounded-full bg-field" />
        </div>
        <div className="h-56 rounded-3xl bg-field border border-line" />
        <div className="flex gap-3 overflow-hidden">
            {[1, 2, 3, 4].map((i) => (
                <div key={i} className="shrink-0 w-44 h-28 rounded-2xl bg-field border border-line" />
            ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 h-80 rounded-2xl bg-field border border-line" />
            <div className="lg:col-span-7 h-80 rounded-2xl bg-field border border-line" />
        </div>
    </div>
);

const Dashboard = () => {
    const { formatCurrency, dataVersion, notify, openExpenseDrawer, isAuthenticated, openAuthModal, categoryMap } = useApp();
    const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
    const [summary, setSummary] = useState(null);
    const [wallets, setWallets] = useState([]);
    const [recent, setRecent] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const loadDashboard = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const [dashRes, walletRes, expRes] = await Promise.all([
                api.insights.dashboard(monthKey),
                api.insights.wallets(monthKey),
                api.expenses.list({ month: monthKey, page: 1, limit: 6, sortBy: 'date', sortDir: 'desc' }),
            ]);
            setSummary(dashRes.data);
            setWallets(walletRes.data);
            setRecent(expRes.data);
        } catch (err) {
            const msg = err.message || 'Failed to load overview';
            setError(msg);
            notify(msg, 'error');
        } finally {
            setLoading(false);
        }
    }, [monthKey, notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadDashboard();
        });
        return () => {
            cancelled = true;
        };
    }, [loadDashboard, dataVersion]);

    if (loading && !summary) {
        return <DashboardSkeleton />;
    }

    if (!summary) {
        return (
            <div className="max-w-md mx-auto mt-16 liquid-card rounded-2xl p-7 text-center space-y-4">
                <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
                <div>
                    <h2 className="text-base font-bold text-t1">Couldn’t load overview</h2>
                    <p className="text-xs text-t2 mt-1">{error || 'Please check your connection and try again.'}</p>
                </div>
                <Button pill size="sm" onClick={loadDashboard}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    Retry
                </Button>
            </div>
        );
    }

    const isFresh =
        summary.income === 0 && summary.monthAll === 0 && summary.plannedSpending === 0 && summary.allTimeTotal === 0;
    const hasPlan = summary.plannedSpending > 0 || summary.income > 0;
    const budgetBase = summary.plannedSpending > 0 ? summary.plannedSpending : summary.income;
    const utilPct = budgetBase > 0 ? (summary.monthSpending / budgetBase) * 100 : 0;
    const isOver = hasPlan && summary.remainingSpendingBudget < 0;
    const heroTone = isOver ? 'alert' : utilPct >= 80 ? 'caution' : 'brand';

    const allCats = summary.categoryBreakdownMonth || [];
    const topFive = allCats.slice(0, 5);
    const otherTotal = allCats.slice(5).reduce((sum, c) => sum + (Number(c.value) || 0), 0);
    const topCats =
        allCats.length > 5 && otherTotal > 0
            ? [...topFive, { categoryId: '__other__', name: 'Other', value: otherTotal, color: '#64748B', isOther: true }]
            : topFive;

    return (
        <div className={cn('space-y-6 animate-fade-up transition-opacity duration-200', loading && 'opacity-65')}>
            {/* Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Overview</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Your money at a glance — calm, clear, and real-time.
                    </p>
                </div>
                <MonthSelector value={monthKey} onChange={setMonthKey} className="self-start sm:self-auto" />
            </div>

            {/* Hero Liquid Glass Banner with Custom Generated 3D Artwork */}
            <div className="relative overflow-hidden rounded-3xl border border-white/10 shadow-[0_24px_55px_-20px_rgba(0,0,0,0.65)] min-h-[220px]">
                <img
                    src={`${import.meta.env.BASE_URL}images/hero-liquid.jpg`}
                    alt=""
                    aria-hidden="true"
                    fetchPriority="high"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover object-right select-none pointer-events-none"
                />
                <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                        background:
                            'linear-gradient(100deg, rgba(9,14,26,0.92) 0%, rgba(9,14,26,0.82) 52%, rgba(9,14,26,0.58) 100%)',
                    }}
                />

                <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
                        <div className="space-y-1.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-teal-300/90">
                                {hasPlan ? 'Safe Left to Spend' : 'Total Spent This Month'}
                            </p>
                            <div className="flex flex-wrap items-baseline gap-3">
                                <span className="text-4xl sm:text-5xl font-extrabold font-display tracking-tight text-white tabular-nums">
                                    {formatCurrency(hasPlan ? summary.remainingSpendingBudget : summary.monthSpending)}
                                </span>
                                {summary.momChangePct !== null && (
                                    <span
                                        className={cn(
                                            'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums backdrop-blur-md',
                                            summary.momChangePct <= 0
                                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/25'
                                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/25',
                                        )}
                                    >
                                        {summary.momChangePct <= 0 ? (
                                            <TrendingDown className="w-3.5 h-3.5" />
                                        ) : (
                                            <TrendingUp className="w-3.5 h-3.5" />
                                        )}
                                        {summary.momChangePct > 0 ? '+' : ''}
                                        {summary.momChangePct}% vs last mo
                                    </span>
                                )}
                            </div>
                            <p className="text-sm text-slate-300 tabular-nums pt-0.5">
                                {hasPlan ? (
                                    <>
                                        Spent <strong className="text-white">{formatCurrency(summary.monthSpending)}</strong> of{' '}
                                        {formatCurrency(budgetBase)}
                                        {summary.daysRemaining > 0 && (
                                            <> · <span className="text-teal-300 font-medium">{formatCurrency(summary.safeDailySpend)}/day</span> ({summary.daysRemaining}d left)</>
                                        )}
                                    </>
                                ) : (
                                    'Start by setting your monthly income in Budgets or adding your first expense.'
                                )}
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2 shrink-0">
                            <Button pill size="md" onClick={() => openExpenseDrawer(null)}>
                                <Plus className="w-4 h-4" />
                                Add Expense
                            </Button>
                            {isFresh && !isAuthenticated && (
                                <Button
                                    pill
                                    size="md"
                                    variant="outline"
                                    onClick={() => openAuthModal('signup')}
                                    className="bg-white/10 text-white border-white/20 hover:bg-white/15 backdrop-blur-md"
                                >
                                    <UserPlus className="w-4 h-4" />
                                    Create Account
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Hero Mini KPIs + Liquid Progress */}
                    <div className="space-y-3">
                        {hasPlan && (
                            <LiquidProgress
                                value={utilPct}
                                tone={heroTone}
                                height="h-2"
                                aria-label="Monthly budget usage"
                                className="bg-white/15 border-white/10"
                            />
                        )}
                        <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-1 max-w-xl">
                            <div className="min-w-0">
                                <p className="text-[11px] uppercase tracking-wider text-slate-400">Income</p>
                                <p className="text-sm sm:text-lg font-bold text-white tabular-nums truncate">
                                    {summary.income > 0 ? formatCurrency(summary.income) : '—'}
                                </p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] uppercase tracking-wider text-slate-400">Spent</p>
                                <p className="text-sm sm:text-lg font-bold text-white tabular-nums truncate">
                                    {formatCurrency(summary.monthSpending)}
                                </p>
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] uppercase tracking-wider text-slate-400">Saved</p>
                                <p className="text-sm sm:text-lg font-bold text-emerald-300 tabular-nums truncate">
                                    {formatCurrency(summary.monthSavings)}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Fresh Account 3-Step Visual Launchpad */}
            {isFresh && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                        { step: '01', title: 'Plan your month', desc: 'Set income & auto-split 50/30/20 across categories.', to: '/planner', color: '#2563EB' },
                        { step: '02', title: 'Add recurring bills', desc: 'Save rent, SIPs, broadband & subscriptions once.', to: '/settings?tab=recurring', color: '#0D9488' },
                        { step: '03', title: 'Track in 2 taps', desc: 'Tap + with smart categories & quick presets.', action: () => openExpenseDrawer(null), color: '#10B981' },
                    ].map((card) =>
                        card.to ? (
                            <Link key={card.step} to={card.to}>
                                <Card interactive className="p-5 h-full flex flex-col gap-2">
                                    <span
                                        className="inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold text-white"
                                        style={{ backgroundColor: card.color }}
                                    >
                                        STEP {card.step}
                                    </span>
                                    <h3 className="text-base font-bold text-t1">{card.title}</h3>
                                    <p className="text-xs text-t2 leading-relaxed">{card.desc}</p>
                                </Card>
                            </Link>
                        ) : (
                            <button key={card.step} type="button" onClick={card.action} className="text-left cursor-pointer">
                                <Card interactive className="p-5 h-full flex flex-col gap-2">
                                    <span
                                        className="inline-flex w-fit px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold text-white"
                                        style={{ backgroundColor: card.color }}
                                    >
                                        STEP {card.step}
                                    </span>
                                    <h3 className="text-base font-bold text-t1">{card.title}</h3>
                                    <p className="text-xs text-t2 leading-relaxed">{card.desc}</p>
                                </Card>
                            </button>
                        ),
                    )}
                </div>
            )}

            {/* Spendee-Style Smooth-Scroll Wallets Strip */}
            {!isFresh && wallets.length > 0 && (
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                        <h2 className="text-sm font-bold font-display text-t1">Wallets</h2>
                        <span className="text-[11px] text-t3 sm:hidden">Swipe to browse</span>
                    </div>
                    <div className="scroll-strip gap-3 pb-1">
                        {wallets.map((w) => {
                            const Icon = WALLET_ICONS[w.id] || Wallet;
                            return (
                                <Link key={w.id} to={`/expenses?month=${monthKey}&paymentMode=${w.id}`} className="shrink-0 w-44">
                                    <Card interactive className="p-4 flex flex-col gap-3">
                                        <div className="flex items-center justify-between">
                                            <div
                                                className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm"
                                                style={{
                                                    background: `linear-gradient(145deg, ${w.accent}ee, ${w.accent}aa)`,
                                                    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 14px -6px ${w.accent}80`,
                                                }}
                                            >
                                                <Icon className="w-4 h-4" />
                                            </div>
                                            <span className="text-[11px] font-medium text-t3 tabular-nums">
                                                {w.sharePct}%
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-xs text-t2 font-medium">{w.label}</p>
                                            <p className="text-base font-bold text-t1 tabular-nums">
                                                {formatCurrency(w.spent)}
                                            </p>
                                        </div>
                                    </Card>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Single Calm Insight Pill Banner */}
            {!isFresh && summary.topInsight && (
                <Link to="/insights" className="block">
                    <Card interactive className="p-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-teal-500/20 to-blue-500/20 border border-teal-500/25 flex items-center justify-center shrink-0">
                                <Sparkles className="w-4.5 h-4.5 text-accent" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-t1 truncate">{summary.topInsight.title}</p>
                                <p className="text-xs text-t2 truncate mt-0.5">{summary.topInsight.message}</p>
                            </div>
                        </div>
                        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-accent shrink-0">
                            View guide <ChevronRight className="w-4 h-4" />
                        </span>
                    </Card>
                </Link>
            )}

            {/* Main 2-Column Visual Summary */}
            {!isFresh && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Spendee Category Infographic Card */}
                    <Card className="lg:col-span-5 p-5 flex flex-col">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-bold font-display text-t1">Spending Breakdown</h2>
                            <Link to="/planner" className="text-xs font-medium text-accent hover:underline">
                                Budgets
                            </Link>
                        </div>

                        {topCats.length === 0 ? (
                            <div className="py-12 text-center space-y-3">
                                <p className="text-xs text-t3">No category spend yet for this month.</p>
                                <Button pill size="sm" variant="outline" onClick={() => openExpenseDrawer(null)}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Add Expense
                                </Button>
                            </div>
                        ) : (
                            <>
                                <div className="h-48 relative">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={topCats}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={56}
                                                outerRadius={80}
                                                paddingAngle={3}
                                                cornerRadius={6}
                                                dataKey="value"
                                                isAnimationActive={false}
                                            >
                                                {topCats.map((entry) => (
                                                    <Cell key={entry.categoryId} fill={entry.color} stroke="none" />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                contentStyle={{
                                                    backgroundColor: 'var(--surface-solid)',
                                                    borderColor: 'var(--border-strong)',
                                                    borderRadius: '12px',
                                                    color: 'var(--text-primary)',
                                                    fontSize: '12px',
                                                }}
                                                formatter={(v) => formatCurrency(v)}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                        <span className="text-[11px] uppercase tracking-wider text-t3">Outflows</span>
                                        <span className="text-base font-bold text-t1 tabular-nums">
                                            {formatCurrency(summary.monthAll)}
                                        </span>
                                        {summary.monthSavings > 0 && (
                                            <span className="text-[11px] text-t3">incl. saved</span>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-2 mt-3">
                                    {topCats.map((cat) => {
                                        const meta = cat.isOther ? null : categoryMap.get(cat.categoryId);
                                        const share = summary.monthAll > 0 ? Math.round((cat.value / summary.monthAll) * 100) : 0;
                                        const rowContent = (
                                            <>
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <CategoryBadge icon={meta?.icon || 'MoreHorizontal'} color={cat.color} size="xs" />
                                                    <span className="text-xs font-medium text-t1 truncate">{cat.name}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-[11px] text-t3 tabular-nums">{share}%</span>
                                                    <span className="text-xs font-semibold text-t1 tabular-nums">
                                                        {formatCurrency(cat.value)}
                                                    </span>
                                                </div>
                                            </>
                                        );
                                        return cat.isOther ? (
                                            <Link
                                                key={cat.categoryId}
                                                to={`/expenses?month=${monthKey}`}
                                                className="flex items-center justify-between gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-hover transition-colors"
                                            >
                                                {rowContent}
                                            </Link>
                                        ) : (
                                            <Link
                                                key={cat.categoryId}
                                                to={`/expenses?month=${monthKey}&category=${cat.categoryId}`}
                                                className="flex items-center justify-between gap-3 p-1.5 -mx-1.5 rounded-xl hover:bg-hover transition-colors"
                                            >
                                                {rowContent}
                                            </Link>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </Card>

                    {/* Recent Activity Timeline */}
                    <Card className="lg:col-span-7 overflow-hidden flex flex-col">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                            <h2 className="text-sm font-bold font-display text-t1">Recent Activity</h2>
                            <Link
                                to={`/expenses?month=${monthKey}`}
                                className="text-xs font-medium text-accent hover:underline inline-flex items-center"
                            >
                                Open Timeline <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>

                        {recent.length === 0 ? (
                            <div className="py-12 text-center space-y-3">
                                <p className="text-xs text-t3">Nothing logged for this month yet.</p>
                                <Button pill size="sm" variant="outline" onClick={() => openExpenseDrawer(null)}>
                                    <Plus className="w-3.5 h-3.5" />
                                    Add First Expense
                                </Button>
                            </div>
                        ) : (
                            <div className="divide-y divide-[var(--border-subtle)] flex-1">
                                {recent.map((tx) => (
                                    <button
                                        key={tx.id}
                                        type="button"
                                        onClick={() => openExpenseDrawer(tx)}
                                        className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-hover transition-colors text-left cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <CategoryBadge icon={tx.categoryIcon} color={tx.categoryColor} size="sm" />
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-t1 truncate">{tx.title}</p>
                                                <p className="text-xs text-t3 truncate">
                                                    {tx.categoryLabel} · {formatDate(tx.date, 'dd MMM')} ·{' '}
                                                    <span className="uppercase">{tx.paymentMode}</span>
                                                </p>
                                            </div>
                                        </div>
                                        <span className="text-sm font-bold text-t1 tabular-nums shrink-0">
                                            {formatCurrency(tx.amount)}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </Card>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
