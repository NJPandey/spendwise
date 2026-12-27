import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
    Sparkles,
    Copy,
    Repeat,
    Plus,
    CheckCircle2,
    Circle,
    Trash2,
    SlidersHorizontal,
    Save,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Toggle from '../components/ui/Toggle';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import SegmentedControl from '../components/ui/SegmentedControl';
import LiquidProgress from '../components/ui/LiquidProgress';
import MonthSelector from '../components/MonthSelector';
import CategoryBadge from '../components/CategoryBadge';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { formatDate, getCurrentMonthKey } from '../utils/format';
import { cn } from '../utils/cn';

const GROUP_PILLS = [
    { value: 'all', label: 'All' },
    { value: 'essentials', label: 'Essentials' },
    { value: 'lifestyle', label: 'Lifestyle' },
    { value: 'financial', label: 'Debt & Fees' },
    { value: 'savings', label: 'Savings' },
];

const MonthlyPlanner = () => {
    const { groupedSelectOptions, formatCurrency, bumpData, dataVersion, notify } = useApp();
    const [searchParams] = useSearchParams();
    const tabParam = searchParams.get('tab');
    const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
    const [plan, setPlan] = useState(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState(tabParam === 'bills' ? 'bills' : 'budgets');
    const [appliedTabParam, setAppliedTabParam] = useState(tabParam);
    if (tabParam !== appliedTabParam) {
        setAppliedTabParam(tabParam);
        if (tabParam === 'bills' || tabParam === 'budgets') setTab(tabParam);
    }
    const [groupFilter, setGroupFilter] = useState('all');
    const [saving, setSaving] = useState(false);

    const [incomeDraft, setIncomeDraft] = useState('');
    const [budgetDrafts, setBudgetDrafts] = useState({});
    const [dirty, setDirty] = useState(false);
    const [showAutoPlan, setShowAutoPlan] = useState(false);
    const [ratios, setRatios] = useState({ needs: 50, wants: 30, savings: 20 });
    const [showBillForm, setShowBillForm] = useState(false);

    const [newBill, setNewBill] = useState({
        title: '',
        amount: '',
        category: 'housing',
        dueDate: `${monthKey}-01`,
        isRecurring: true,
    });

    const loadPlan = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.plans.get(monthKey);
            const p = res.data;
            setPlan(p);
            setIncomeDraft(p.income > 0 ? String(p.income) : '');
            const drafts = {};
            for (const b of p.categoryBudgets) {
                drafts[b.categoryId] = b.planned > 0 ? String(b.planned) : '';
            }
            setBudgetDrafts(drafts);
            setDirty(false);
        } catch (err) {
            notify(err.message || 'Failed to load budgets', 'error');
        } finally {
            setLoading(false);
        }
    }, [monthKey, notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadPlan();
        });
        return () => {
            cancelled = true;
        };
    }, [loadPlan, dataVersion]);

    const handleSave = async () => {
        try {
            setSaving(true);
            const budgets = {};
            for (const [k, v] of Object.entries(budgetDrafts)) {
                const n = parseFloat(v);
                budgets[k] = Number.isFinite(n) && n > 0 ? n : 0;
            }
            const res = await api.plans.save(monthKey, {
                income: parseFloat(incomeDraft) || 0,
                budgets,
            });
            setPlan(res.data);
            setDirty(false);
            bumpData();
            notify('Monthly budgets saved!');
        } catch (err) {
            notify(err.message || 'Failed to save', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleAutoPlan = async () => {
        const inc = parseFloat(incomeDraft);
        if (!inc || inc <= 0) {
            notify('Enter your monthly income first', 'error');
            return;
        }
        const sum = ratios.needs + ratios.wants + ratios.savings;
        if (Math.abs(sum - 100) > 0.1) {
            notify('Sliders must total 100%', 'error');
            return;
        }
        try {
            setSaving(true);
            const res = await api.plans.autoPlan(monthKey, {
                income: inc,
                needsRatio: ratios.needs / 100,
                wantsRatio: ratios.wants / 100,
                savingsRatio: ratios.savings / 100,
            });
            setPlan(res.data);
            const drafts = {};
            for (const b of res.data.categoryBudgets) {
                drafts[b.categoryId] = b.planned > 0 ? String(b.planned) : '';
            }
            setBudgetDrafts(drafts);
            setDirty(false);
            setShowAutoPlan(false);
            bumpData();
            notify(`Applied ${ratios.needs}/${ratios.wants}/${ratios.savings} plan!`);
        } catch (err) {
            notify(err.message || 'Auto-plan failed', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleCopyPrevious = async () => {
        if (dirty && !window.confirm('You have unsaved budget changes. Copy last month and discard your drafts?')) return;
        try {
            await api.plans.copyPrevious(monthKey);
            bumpData();
            notify('Copied plan from last month');
        } catch (err) {
            notify(err.message || 'Nothing found in last month', 'info');
        }
    };

    const handleApplyRecurring = async () => {
        if (dirty && !window.confirm('You have unsaved budget changes. Apply recurring bills and discard your drafts?')) return;
        try {
            const res = await api.plans.applyRecurring(monthKey);
            bumpData();
            notify(
                res.data.addedCount > 0
                    ? `Added ${res.data.addedCount} recurring bill${res.data.addedCount === 1 ? '' : 's'}`
                    : 'All recurring bills already added',
                res.data.addedCount > 0 ? 'success' : 'info',
            );
        } catch (err) {
            notify(err.message || 'Failed to apply recurring bills', 'error');
        }
    };

    const handleAddBill = async (e) => {
        e.preventDefault();
        if (!newBill.title.trim() || !parseFloat(newBill.amount)) return;
        try {
            await api.plans.addItem(monthKey, {
                title: newBill.title.trim(),
                amount: parseFloat(newBill.amount),
                category: newBill.category,
                dueDate: newBill.dueDate || null,
                isRecurring: newBill.isRecurring,
            });
            setNewBill({ title: '', amount: '', category: newBill.category, dueDate: `${monthKey}-01`, isRecurring: true });
            setShowBillForm(false);
            bumpData();
            notify('Bill scheduled');
        } catch (err) {
            notify(err.message || 'Failed to add bill', 'error');
        }
    };

    const handleToggleBill = async (item) => {
        try {
            if (item.completed) {
                await api.plans.updateItem(monthKey, item.id, { completed: false });
            } else {
                await api.plans.markPaid(monthKey, item.id, { logExpense: true, paymentMode: 'upi' });
                notify(`Paid & logged ${item.title}`);
            }
            bumpData();
        } catch (err) {
            notify(err.message || 'Failed to update bill', 'error');
        }
    };

    const handleDeleteBill = async (itemId) => {
        try {
            await api.plans.removeItem(monthKey, itemId);
            bumpData();
        } catch (err) {
            notify(err.message || 'Failed to remove bill', 'error');
        }
    };

    const liveBudgeted = useMemo(
        () =>
            Object.values(budgetDrafts).reduce((sum, v) => {
                const n = parseFloat(v);
                return sum + (Number.isFinite(n) && n > 0 ? n : 0);
            }, 0),
        [budgetDrafts],
    );
    const liveIncome = parseFloat(incomeDraft) || 0;
    const leftToAssign = liveIncome - liveBudgeted;

    const visibleBudgets = useMemo(() => {
        if (!plan) return [];
        return plan.categoryBudgets.filter((b) => groupFilter === 'all' || b.group === groupFilter);
    }, [plan, groupFilter]);

    const budgetBreakdown = useMemo(() => {
        if (!plan) return { spendingActual: 0, spendingBudgeted: 0, savingsActual: 0, savingsBudgeted: 0 };
        return plan.categoryBudgets.reduce(
            (acc, b) => {
                const draftVal = parseFloat(budgetDrafts[b.categoryId]);
                const planned = Number.isFinite(draftVal) && draftVal > 0 ? draftVal : 0;
                if (b.group === 'savings') {
                    acc.savingsActual += Number(b.actual || 0);
                    acc.savingsBudgeted += planned;
                } else {
                    acc.spendingActual += Number(b.actual || 0);
                    acc.spendingBudgeted += planned;
                }
                return acc;
            },
            { spendingActual: 0, spendingBudgeted: 0, savingsActual: 0, savingsBudgeted: 0 },
        );
    }, [plan, budgetDrafts]);

    if (loading && !plan) {
        return <div className="py-24 text-center text-xs text-t3">Loading budgets...</div>;
    }
    if (!plan) return null;

    const spendingPct = budgetBreakdown.spendingBudgeted > 0
        ? (budgetBreakdown.spendingActual / budgetBreakdown.spendingBudgeted) * 100
        : 0;
    const savingsPct = budgetBreakdown.savingsBudgeted > 0
        ? (budgetBreakdown.savingsActual / budgetBreakdown.savingsBudgeted) * 100
        : 0;
    const pendingBills = plan.plannedItems.filter((i) => !i.completed).length;
    const activeGroupLabel = GROUP_PILLS.find((g) => g.value === groupFilter)?.label || 'All';

    const handleMonthChange = (nextMonth) => {
        if (dirty && !window.confirm('You have unsaved budget changes. Switch month and discard them?')) return;
        setMonthKey(nextMonth);
    };

    return (
        <div className="space-y-5 animate-fade-up">
            {/* Breadcrumbs */}
            <Breadcrumbs
                items={[
                    { label: 'Overview', to: '/' },
                    {
                        label: 'Budgets',
                        to: '/planner',
                        onClick: () => {
                            setTab('budgets');
                            setGroupFilter('all');
                        },
                    },
                    { label: tab === 'bills' ? 'Upcoming Bills' : activeGroupLabel },
                ]}
            />

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Budgets</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Liquid budgets & monthly bill planning.
                    </p>
                </div>
                <MonthSelector value={monthKey} onChange={handleMonthChange} className="self-start sm:self-auto" />
            </div>

            {/* Liquid Overview Card + Actions */}
            <Card className="p-5 sm:p-6 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                    <div className="md:col-span-3">
                        <Input
                            label="Monthly Income"
                            type="number"
                            min="0"
                            step="100"
                            placeholder="e.g. 120000"
                            value={incomeDraft}
                            onChange={(e) => {
                                setIncomeDraft(e.target.value);
                                setDirty(true);
                            }}
                        />
                    </div>
                    <div className="md:col-span-5 space-y-3">
                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs gap-2">
                                <span className="text-t2 font-medium">Spending Budget</span>
                                <span className="text-t1 font-semibold tabular-nums">
                                    {formatCurrency(budgetBreakdown.spendingActual)} / {formatCurrency(budgetBreakdown.spendingBudgeted)}
                                </span>
                            </div>
                            <LiquidProgress
                                value={spendingPct}
                                tone={spendingPct > 100 ? 'alert' : spendingPct >= 80 ? 'caution' : 'brand'}
                                aria-label="Spending budget used"
                                showWave
                            />
                        </div>
                        {(budgetBreakdown.savingsBudgeted > 0 || budgetBreakdown.savingsActual > 0) && (
                            <div className="space-y-1">
                                <div className="flex justify-between text-[11px] gap-2">
                                    <span className="text-t2 font-medium">Savings & SIP Target</span>
                                    <span className="text-emerald-500 font-semibold tabular-nums">
                                        {formatCurrency(budgetBreakdown.savingsActual)} / {formatCurrency(budgetBreakdown.savingsBudgeted)}
                                    </span>
                                </div>
                                <LiquidProgress
                                    value={savingsPct}
                                    tone="positive"
                                    height="h-2"
                                    aria-label="Savings target progress"
                                />
                            </div>
                        )}
                    </div>
                    <div className="md:col-span-4 flex flex-col sm:flex-row md:flex-col items-start sm:items-center md:items-end justify-between gap-2">
                        <div className="md:text-right">
                            <p className="text-[11px] uppercase tracking-wider text-t3">Left to Assign</p>
                            <p
                                className={cn(
                                    'text-2xl font-bold tabular-nums',
                                    liveIncome === 0 ? 'text-t3' : leftToAssign >= 0 ? 'text-emerald-500' : 'text-rose-500',
                                )}
                            >
                                {formatCurrency(leftToAssign)}
                            </p>
                        </div>
                        {dirty && (
                            <Button pill size="sm" onClick={handleSave} isLoading={saving}>
                                <Save className="w-3.5 h-3.5" />
                                Save Plan
                            </Button>
                        )}
                    </div>
                </div>

                {/* Action Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-line">
                    <Button pill size="sm" variant={showAutoPlan ? 'primary' : 'outline'} onClick={() => setShowAutoPlan((v) => !v)}>
                        <Sparkles className="w-3.5 h-3.5" />
                        Auto-Plan Sliders
                    </Button>
                    <Button pill size="sm" variant="outline" onClick={handleCopyPrevious}>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Last Month
                    </Button>
                    <Button pill size="sm" variant="outline" onClick={handleApplyRecurring}>
                        <Repeat className="w-3.5 h-3.5" />
                        Apply Recurring
                    </Button>
                </div>

                {/* Interactive Liquid Ratio Sliders */}
                {showAutoPlan && (
                    <div className="p-4 rounded-2xl bg-field border border-line space-y-4 animate-fade-in">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-t1 flex items-center gap-1.5">
                                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-500" />
                                Adjust 50/30/20 allocation ({ratios.needs + ratios.wants + ratios.savings}%)
                            </p>
                            <div className="flex gap-1.5">
                                {[
                                    { label: '50/30/20', n: 50, w: 30, s: 20 },
                                    { label: '60/20/20', n: 60, w: 20, s: 20 },
                                    { label: '40/25/35', n: 40, w: 25, s: 35 },
                                ].map((p) => (
                                    <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => setRatios({ needs: p.n, wants: p.w, savings: p.s })}
                                        className="px-2.5 py-1 rounded-full text-[11px] font-medium border border-line hover:bg-hover text-t2 cursor-pointer"
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            {[
                                { key: 'needs', label: 'Needs', color: 'text-blue-500' },
                                { key: 'wants', label: 'Wants', color: 'text-rose-400' },
                                { key: 'savings', label: 'Savings', color: 'text-emerald-500' },
                            ].map((s) => (
                                <div key={s.key} className="space-y-1.5">
                                    <div className="flex justify-between text-xs">
                                        <span className="text-t2 font-medium">{s.label}</span>
                                        <span className={cn('font-bold tabular-nums', s.color)}>
                                            {ratios[s.key]}% · {formatCurrency((liveIncome * ratios[s.key]) / 100)}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="10"
                                        max="80"
                                        step="5"
                                        value={ratios[s.key]}
                                        onChange={(e) => setRatios((p) => ({ ...p, [s.key]: Number(e.target.value) }))}
                                        className="w-full liquid-slider"
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="flex justify-end gap-2">
                            <Button pill size="sm" variant="ghost" onClick={() => setShowAutoPlan(false)}>
                                Cancel
                            </Button>
                            <Button pill size="sm" onClick={handleAutoPlan} isLoading={saving}>
                                Generate Budgets
                            </Button>
                        </div>
                    </div>
                )}
            </Card>

            {/* Segmented Tabs + Group Scroll Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <SegmentedControl
                    value={tab}
                    onChange={setTab}
                    className="self-start sm:self-auto"
                    options={[
                        { value: 'budgets', label: 'Category Budgets' },
                        { value: 'bills', label: pendingBills > 0 ? `Bills (${pendingBills})` : 'Bills' },
                    ]}
                />

                {tab === 'budgets' && (
                    <div className="scroll-strip gap-1.5 pb-0.5">
                        {GROUP_PILLS.map((g) => (
                            <button
                                key={g.value}
                                type="button"
                                onClick={() => setGroupFilter(g.value)}
                                className={cn(
                                    'px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer shrink-0',
                                    groupFilter === g.value
                                        ? 'bg-[var(--surface-active)] border-teal-500/40 text-t1'
                                        : 'border-line bg-field text-t2 hover:text-t1',
                                )}
                            >
                                {g.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* TAB 1: Spendee Visual Budget Cards with Glossy Badges & Liquid Bars */}
            {tab === 'budgets' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {visibleBudgets.map((row) => {
                        const draftNum = parseFloat(budgetDrafts[row.categoryId]) || 0;
                        const pct = draftNum > 0 ? (row.actual / draftNum) * 100 : 0;
                        const remaining = draftNum - row.actual;
                        const isPaidFixed = row.isFixed && draftNum > 0 && row.actual === draftNum;
                        const isOver = draftNum > 0 && remaining < 0 && row.group !== 'savings';
                        const isWarn = draftNum > 0 && !isOver && !row.isFixed && pct >= 80 && row.group !== 'savings';
                        const tone =
                            row.group === 'savings' || isPaidFixed
                                ? 'positive'
                                : isOver
                                  ? 'alert'
                                  : isWarn
                                    ? 'caution'
                                    : 'brand';

                        return (
                            <Card key={row.categoryId} interactive className="p-4 sm:p-5 space-y-3.5">
                                <div className="flex items-center justify-between gap-3">
                                    <Link
                                        to={`/expenses?month=${monthKey}&category=${row.categoryId}`}
                                        className="flex items-center gap-3 min-w-0"
                                    >
                                        <CategoryBadge icon={row.icon} color={row.color} size="md" />
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-bold text-t1 truncate">{row.label}</h3>
                                            <p className="text-xs text-t3 tabular-nums">
                                                Spent {formatCurrency(row.actual)}
                                                {row.txCount > 0 ? ` · ${row.txCount} tx` : ''}
                                            </p>
                                        </div>
                                    </Link>

                                    <div className="w-28 shrink-0">
                                        <input
                                            type="number"
                                            min="0"
                                            step="100"
                                            placeholder="Set cap"
                                            aria-label={`Budget cap for ${row.label}`}
                                            value={budgetDrafts[row.categoryId] ?? ''}
                                            onChange={(e) => {
                                                setBudgetDrafts((p) => ({ ...p, [row.categoryId]: e.target.value }));
                                                setDirty(true);
                                            }}
                                            className="w-full h-9 rounded-xl border border-line bg-field px-3 text-right text-sm font-semibold text-t1 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/35"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <LiquidProgress value={draftNum > 0 ? pct : row.actual > 0 ? 100 : 0} tone={tone} height="h-2.5" />
                                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                                        <span
                                            className={cn(
                                                'font-medium',
                                                isPaidFixed
                                                    ? 'text-emerald-500'
                                                    : isOver
                                                      ? 'text-rose-500'
                                                      : isWarn
                                                        ? 'text-amber-500'
                                                        : 'text-t2',
                                            )}
                                        >
                                            {isPaidFixed
                                                ? 'Paid in full ✓'
                                                : draftNum > 0
                                                  ? `${Math.round(pct)}% used`
                                                  : 'No cap set'}
                                        </span>
                                        {draftNum > 0 && !isPaidFixed && (
                                            <span className={cn('font-semibold', isOver ? 'text-rose-500' : 'text-emerald-500')}>
                                                {remaining >= 0
                                                    ? `${formatCurrency(remaining)} left`
                                                    : `${formatCurrency(Math.abs(remaining))} over`}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* TAB 2: Scheduled Bills Checklist */}
            {tab === 'bills' && (
                <Card className="overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                        <div>
                            <h2 className="text-sm font-bold text-t1">Scheduled Bills & SIPs</h2>
                            <p className="text-xs text-t3 tabular-nums">
                                {pendingBills} pending · {formatCurrency(plan.totals.plannedItemsPending)} remaining
                            </p>
                        </div>
                        <Button pill size="sm" onClick={() => setShowBillForm((v) => !v)}>
                            <Plus className="w-3.5 h-3.5" />
                            Schedule
                        </Button>
                    </div>

                    {showBillForm && (
                        <form onSubmit={handleAddBill} className="p-5 border-b border-line bg-field/60 space-y-4 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <Input
                                    label="Bill Name"
                                    placeholder="e.g. Rent, Broadband"
                                    value={newBill.title}
                                    onChange={(e) => setNewBill((p) => ({ ...p, title: e.target.value }))}
                                    required
                                />
                                <Input
                                    label="Amount"
                                    type="number"
                                    min="1"
                                    step="0.01"
                                    value={newBill.amount}
                                    onChange={(e) => setNewBill((p) => ({ ...p, amount: e.target.value }))}
                                    required
                                />
                                <Select
                                    label="Category"
                                    value={newBill.category}
                                    onChange={(e) => setNewBill((p) => ({ ...p, category: e.target.value }))}
                                    groups={groupedSelectOptions}
                                />
                                <Input
                                    label="Due Date"
                                    type="date"
                                    value={newBill.dueDate}
                                    onChange={(e) => setNewBill((p) => ({ ...p, dueDate: e.target.value }))}
                                />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <Toggle
                                    checked={newBill.isRecurring}
                                    onChange={(val) => setNewBill((p) => ({ ...p, isRecurring: val }))}
                                    label="Repeat monthly"
                                />
                                <div className="flex gap-2">
                                    <Button type="button" pill size="sm" variant="ghost" onClick={() => setShowBillForm(false)}>
                                        Cancel
                                    </Button>
                                    <Button type="submit" pill size="sm">Save Bill</Button>
                                </div>
                            </div>
                        </form>
                    )}

                    {plan.plannedItems.length === 0 ? (
                        <div className="py-12 px-5 text-center text-xs text-t3">
                            No bills scheduled yet. Click Schedule or Apply Recurring above.
                        </div>
                    ) : (
                        <div className="divide-y divide-[var(--border-subtle)]">
                            {plan.plannedItems.map((item) => (
                                <div key={item.id} className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-hover transition-colors">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleBill(item)}
                                            className="shrink-0 text-t3 hover:text-emerald-500 transition-colors cursor-pointer"
                                            aria-label={item.completed ? 'Mark pending' : 'Mark paid'}
                                        >
                                            {item.completed ? (
                                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                            ) : (
                                                <Circle className="w-5 h-5" />
                                            )}
                                        </button>
                                        <CategoryBadge icon={item.categoryIcon} color={item.categoryColor} size="sm" />
                                        <div className="min-w-0">
                                            <p className={cn('text-sm font-semibold truncate', item.completed ? 'text-t3 line-through' : 'text-t1')}>
                                                {item.title}
                                            </p>
                                            <p className="text-xs text-t3">
                                                {item.categoryLabel}
                                                {item.dueDate ? ` · Due ${formatDate(item.dueDate, 'dd MMM')}` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 shrink-0">
                                        <span className="text-sm font-bold text-t1 tabular-nums">
                                            {formatCurrency(item.amount)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteBill(item.id)}
                                            className="p-1.5 rounded-lg text-t3 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                                            aria-label={`Delete bill ${item.title}`}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </Card>
            )}
        </div>
    );
};

export default MonthlyPlanner;
