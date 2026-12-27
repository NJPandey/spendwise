import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
    AlertTriangle,
    AlertCircle,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Share2,
    Sliders,
    Sparkles,
} from 'lucide-react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import LiquidProgress from '../components/ui/LiquidProgress';
import MonthSelector from '../components/MonthSelector';
import CategoryBadge from '../components/CategoryBadge';
import ShareReportModal from '../components/ShareReportModal';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { getCurrentMonthKey } from '../utils/format';
import { cn } from '../utils/cn';

const Insights = () => {
    const { formatCurrency, dataVersion, notify, categoryMap } = useApp();
    const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showSim, setShowSim] = useState(true);
    const [showAllTips, setShowAllTips] = useState(false);
    const [showAllTrimmable, setShowAllTrimmable] = useState(false);
    const [showShare, setShowShare] = useState(false);
    const [cutPcts, setCutPcts] = useState({});

    const loadReport = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.insights.report(monthKey);
            setReport(res.data);
            setCutPcts((prev) => {
                const next = { ...prev };
                for (const c of res.data.trimmableCategories) {
                    if (next[c.categoryId] === undefined) next[c.categoryId] = 15;
                }
                return next;
            });
        } catch (err) {
            notify(err.message || 'Failed to load insights', 'error');
        } finally {
            setLoading(false);
        }
    }, [monthKey, notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadReport();
        });
        return () => {
            cancelled = true;
        };
    }, [loadReport, dataVersion]);

    const visibleTrimmable = useMemo(() => {
        if (!report?.trimmableCategories) return [];
        return showAllTrimmable ? report.trimmableCategories : report.trimmableCategories.slice(0, 4);
    }, [report, showAllTrimmable]);

    const sim = useMemo(() => {
        if (!visibleTrimmable.length) return { monthly: 0, yearly: 0 };
        const monthly = visibleTrimmable.reduce(
            (sum, c) => sum + (c.actual * (cutPcts[c.categoryId] ?? 0)) / 100,
            0,
        );
        return { monthly: Math.round(monthly), yearly: Math.round(monthly * 12) };
    }, [visibleTrimmable, cutPcts]);

    if (loading && !report) {
        return <div className="py-24 text-center text-xs text-t3">Analyzing your cashflow...</div>;
    }
    if (!report) return null;

    const ringPct = Math.max(0, Math.min(100, report.healthScore));
    const ringCircumference = 2 * Math.PI * 44;
    const ringOffset = ringCircumference * (1 - ringPct / 100);

    return (
        <div className="space-y-6 animate-fade-up">
            <Breadcrumbs items={[{ label: 'Overview', to: '/' }, { label: 'Insights' }]} />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Insights</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Actionable ways to save more and stay balanced.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    <Button pill variant="outline" size="sm" onClick={() => setShowShare(true)}>
                        <Share2 className="w-3.5 h-3.5" />
                        Share Report
                    </Button>
                    <MonthSelector value={monthKey} onChange={setMonthKey} />
                </div>
            </div>

            {/* Health Ring + 50/30/20 Liquid Split */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <Card className="lg:col-span-4 p-6 flex items-center gap-5">
                    <div className="relative w-28 h-28 shrink-0">
                        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                            <circle cx="50" cy="50" r="44" fill="none" stroke="var(--border-strong)" strokeWidth="8" />
                            <defs>
                                <linearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#14B8A6" />
                                    <stop offset="100%" stopColor="#2563EB" />
                                </linearGradient>
                            </defs>
                            <circle
                                cx="50"
                                cy="50"
                                r="44"
                                fill="none"
                                stroke="url(#scoreGrad)"
                                strokeWidth="8"
                                strokeLinecap="round"
                                strokeDasharray={ringCircumference}
                                strokeDashoffset={ringOffset}
                                className="transition-all duration-700 ease-out"
                            />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="text-2xl font-extrabold font-display text-t1 tabular-nums">
                                {report.healthScore}
                            </span>
                            <span className="text-[10px] text-t3">/ 100</span>
                        </div>
                    </div>

                    <div className="space-y-1">
                        <p className="text-xs uppercase tracking-wider text-t3 font-semibold">Health Score</p>
                        <p className="text-lg font-bold text-t1">{report.healthLabel}</p>
                        <p className="text-xs text-t2 tabular-nums">
                            Savings rate: <strong className="text-emerald-500">{report.savingsRatePct}%</strong>
                        </p>
                        <p className="text-xs text-t3 tabular-nums">
                            Projected spend: {formatCurrency(report.projectedMonthEndSpending)}
                        </p>
                    </div>
                </Card>

                <Card className="lg:col-span-8 p-6 space-y-4">
                    <h2 className="text-sm font-bold font-display text-t1">50 / 30 / 20 Balance</h2>
                    {[
                        { key: 'needs', label: 'Needs & Debt', target: 'Target ≤ 50%', tone: report.rule503020.needs.pct > 55 ? 'alert' : 'brand', data: report.rule503020.needs, note: null },
                        { key: 'wants', label: 'Wants / Lifestyle', target: 'Target ≤ 30%', tone: report.rule503020.wants.pct > 35 ? 'alert' : 'caution', data: report.rule503020.wants, note: null },
                        {
                            key: 'savings',
                            label: 'Savings & Surplus',
                            target: 'Target ≥ 20%',
                            tone: 'positive',
                            data: report.rule503020.savings,
                            note:
                                report.income > 0 && report.rule503020.savings.actual > report.actualSavings
                                    ? `${formatCurrency(report.actualSavings)} saved/invested + ${formatCurrency(report.rule503020.savings.actual - report.actualSavings)} unspent cash`
                                    : null,
                        },
                    ].map((row) => (
                        <div key={row.key} className="space-y-1.5">
                            <div className="flex justify-between text-xs gap-2">
                                <span className="font-semibold text-t1">
                                    {row.label} <span className="font-normal text-t3">· {row.target}</span>
                                </span>
                                <span className="text-t2 tabular-nums">
                                    {formatCurrency(row.data.actual)}{report.income > 0 ? ` (${Math.round(row.data.pct)}%)` : ''}
                                </span>
                            </div>
                            <LiquidProgress value={row.data.pct} tone={row.tone} height="h-2.5" />
                            {row.note && <p className="text-[11px] text-t3 tabular-nums">{row.note}</p>}
                        </div>
                    ))}
                </Card>
            </div>

            {/* Health Score 4-Pillar Breakdown */}
            {report.scoreBreakdown && (
                <Card className="p-5 sm:p-6 space-y-3">
                    <h2 className="text-sm font-bold font-display text-t1">Health Score Breakdown</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {(Array.isArray(report.scoreBreakdown)
                            ? report.scoreBreakdown
                            : Object.entries(report.scoreBreakdown).map(([key, val]) => ({
                                  key,
                                  label: typeof val === 'object' && val?.label ? val.label : key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
                                  score: typeof val === 'object' ? Number(val?.score ?? 0) : Number(val ?? 0),
                                  max: typeof val === 'object' ? Number(val?.max ?? 25) : 25,
                              }))
                        ).map((pillar) => {
                            const max = pillar.max || 25;
                            const pct = max > 0 ? Math.min(100, (pillar.score / max) * 100) : 0;
                            return (
                                <div key={pillar.key || pillar.label} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs gap-2">
                                        <span className="font-medium text-t2 truncate">{pillar.label}</span>
                                        <span className="font-bold text-t1 tabular-nums shrink-0">
                                            {Math.round(pillar.score)}/{max}
                                        </span>
                                    </div>
                                    <LiquidProgress
                                        value={pct}
                                        tone={pct >= 75 ? 'positive' : pct >= 45 ? 'caution' : 'alert'}
                                        height="h-2"
                                        aria-label={`${pillar.label}: ${Math.round(pillar.score)} out of ${max}`}
                                    />
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* Recommendations */}
            <Card className="overflow-hidden">
                <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-accent" />
                        <h2 className="text-sm font-bold font-display text-t1">Smart Saving Advice</h2>
                    </div>
                    {report.tips.length > 5 && (
                        <button
                            type="button"
                            onClick={() => setShowAllTips((v) => !v)}
                            className="text-xs font-semibold text-accent hover:underline cursor-pointer"
                        >
                            {showAllTips ? 'Show fewer' : `Show all (${report.tips.length})`}
                        </button>
                    )}
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                    {(showAllTips ? report.tips : report.tips.slice(0, 5)).map((tip) => {
                        const rowContent = (
                            <>
                                <div className="flex items-start gap-3 min-w-0">
                                    {tip.severity === 'positive' ? (
                                        <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 mt-0.5 shrink-0" />
                                    ) : tip.severity === 'high' ? (
                                        <AlertTriangle className="w-4.5 h-4.5 text-rose-500 mt-0.5 shrink-0" />
                                    ) : (
                                        <AlertCircle className="w-4.5 h-4.5 text-amber-500 mt-0.5 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-t1">{tip.title}</p>
                                        <p className="text-xs text-t2 mt-0.5 leading-relaxed">{tip.message}</p>
                                    </div>
                                </div>
                                <div className="shrink-0 flex items-center gap-2">
                                    {tip.monthlySavingsPotential > 0 && (
                                        <span className="hidden sm:inline-block text-xs font-semibold text-emerald-500 tabular-nums px-2 py-0.5 rounded-full bg-emerald-500/12">
                                            +{formatCurrency(tip.monthlySavingsPotential)}/mo
                                        </span>
                                    )}
                                    <ChevronRight className="w-4 h-4 text-t3 group-hover:text-t1" />
                                </div>
                            </>
                        );
                        return tip.actionPath === '/insights' ? (
                            <button
                                key={tip.id}
                                type="button"
                                onClick={() => {
                                    setShowSim(true);
                                    setTimeout(() => {
                                        document.getElementById('simulator')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                    }, 50);
                                }}
                                className="w-full text-left flex items-start justify-between gap-4 px-5 py-4 hover:bg-hover transition-colors group cursor-pointer"
                            >
                                {rowContent}
                            </button>
                        ) : (
                            <Link
                                key={tip.id}
                                to={tip.actionPath}
                                className="flex items-start justify-between gap-4 px-5 py-4 hover:bg-hover transition-colors group"
                            >
                                {rowContent}
                            </Link>
                        );
                    })}
                </div>
            </Card>

            {/* 6-Month Cashflow Trend + What-If Simulator */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <Card className="p-5 sm:p-6">
                    <h2 className="text-sm font-bold font-display text-t1 mb-4">6-Month Cashflow</h2>
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={report.trend} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="swSpend" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#2563EB" stopOpacity={0.32} />
                                        <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="swSave" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                                <XAxis dataKey="label" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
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
                                <Area type="monotone" dataKey="spending" name="Spending" stroke="#3B82F6" fill="url(#swSpend)" strokeWidth={2.5} isAnimationActive={false} />
                                <Area type="monotone" dataKey="savings" name="Saved" stroke="#10B981" fill="url(#swSave)" strokeWidth={2.5} isAnimationActive={false} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </Card>

                <Card id="simulator" className="overflow-hidden flex flex-col">
                    <button
                        type="button"
                        onClick={() => setShowSim((v) => !v)}
                        aria-expanded={showSim}
                        className="px-5 py-4 flex items-center justify-between border-b border-line hover:bg-hover transition-colors cursor-pointer"
                    >
                        <span className="flex items-center gap-2 text-sm font-bold font-display text-t1">
                            <Sliders className="w-4 h-4 text-accent" />
                            What-If Savings Simulator
                        </span>
                        <ChevronDown className={cn('w-4 h-4 text-t3 transition-transform', showSim && 'rotate-180')} />
                    </button>

                    {showSim && (
                        <div className="p-5 space-y-4 flex-1 flex flex-col justify-between animate-fade-in">
                            {report.trimmableCategories.length === 0 ? (
                                <p className="py-10 text-center text-xs text-t3">
                                    Log Lifestyle expenses to simulate savings here.
                                </p>
                            ) : (
                                <>
                                    <div className="space-y-4">
                                        {visibleTrimmable.map((cat) => {
                                            const pct = cutPcts[cat.categoryId] ?? 0;
                                            const saved = (cat.actual * pct) / 100;
                                            return (
                                                <div key={cat.categoryId} className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2 text-xs">
                                                        <span className="flex items-center gap-2 font-medium text-t1 min-w-0">
                                                            <CategoryBadge icon={cat.icon} color={cat.color} size="xs" />
                                                            <span className="truncate">{cat.label}</span>
                                                        </span>
                                                        <span className="text-emerald-500 font-semibold tabular-nums shrink-0">
                                                            -{pct}% · +{formatCurrency(saved)}/mo
                                                        </span>
                                                    </div>
                                                    <input
                                                        type="range"
                                                        min="0"
                                                        max="50"
                                                        step="5"
                                                        aria-label={`Cut percentage for ${cat.label}`}
                                                        value={pct}
                                                        onChange={(e) =>
                                                            setCutPcts((p) => ({
                                                                ...p,
                                                                [cat.categoryId]: Number(e.target.value),
                                                            }))
                                                        }
                                                        className="w-full liquid-slider"
                                                    />
                                                </div>
                                            );
                                        })}
                                        {report.trimmableCategories.length > 4 && (
                                            <button
                                                type="button"
                                                onClick={() => setShowAllTrimmable((v) => !v)}
                                                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
                                            >
                                                {showAllTrimmable
                                                    ? 'Show top 4 categories'
                                                    : `Show all ${report.trimmableCategories.length} categories`}
                                            </button>
                                        )}
                                    </div>

                                    <div className="p-4 rounded-2xl bg-gradient-to-r from-teal-500/15 to-blue-500/15 border border-teal-500/25 flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-[11px] uppercase tracking-wider text-t2 font-medium">Extra / Month</p>
                                            <p className="text-xl font-bold text-emerald-500 tabular-nums">{formatCurrency(sim.monthly)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[11px] uppercase tracking-wider text-t2 font-medium">Extra / Year</p>
                                            <p className="text-xl font-bold text-t1 tabular-nums">{formatCurrency(sim.yearly)}</p>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </Card>
            </div>

            <ShareReportModal
                open={showShare}
                onClose={() => setShowShare(false)}
                reportType="monthly_expense"
                title={`Monthly Expense Report (${monthKey})`}
                subtitle={`Health Score ${report.healthScore}/100`}
                payload={{
                    monthKey,
                    healthScore: report.healthScore,
                    totalSpent: report.actualSpending ?? 0,
                    categories: (
                        report.allCategories ||
                        report.categoryBreakdown ||
                        report.trimmableCategories ||
                        []
                    ).map((c) => ({
                        name: categoryMap?.get(c.categoryId)?.label || c.categoryName || c.label || c.name || c.categoryId,
                        actual: c.actual ?? c.value ?? 0,
                        group: c.group || categoryMap?.get(c.categoryId)?.group || '',
                    })),
                }}
                excelRows={(
                    report.allCategories ||
                    report.categoryBreakdown ||
                    report.trimmableCategories ||
                    []
                ).map((c) => ({
                    Category: categoryMap?.get(c.categoryId)?.label || c.categoryName || c.label || c.name || c.categoryId,
                    Group: c.group || categoryMap?.get(c.categoryId)?.group || '',
                    Actual: c.actual ?? c.value ?? 0,
                }))}
                excelSheetName="Monthly Report"
            />
        </div>
    );
};

export default Insights;
