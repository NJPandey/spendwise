import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    Plus,
    Calendar,
    CalendarDays,
    CalendarRange,
    TrendingUp,
    CheckCircle2,
    Trash2,
    ArrowRight,
    Repeat,
    X,
    Pencil,
    RotateCcw,
    Ban,
} from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Toggle from '../components/ui/Toggle';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import SegmentedControl from '../components/ui/SegmentedControl';
import LiquidProgress from '../components/ui/LiquidProgress';
import CategoryBadge from '../components/CategoryBadge';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { PAYMENT_MODES } from '../utils/constants';
import { formatDate, getTodayKey } from '../utils/format';
import { cn } from '../utils/cn';

const HORIZON_OPTIONS = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
    { value: 'year', label: 'Year' },
];

const PRIORITY_STYLES = {
    essential: 'bg-blue-500/15 text-blue-500 border-blue-500/25',
    normal: 'bg-teal-500/15 text-teal-500 border-teal-500/25',
    optional: 'bg-amber-500/15 text-amber-500 border-amber-500/25',
};

const FutureExpenseModal = ({ open, initial, defaultHorizon, defaultDate, onClose, onSaved }) => {
    const { categories, bumpData, notify, settings } = useApp();
    const isEdit = Boolean(initial?.id);
    const [submitting, setSubmitting] = useState(false);
    const [form, setForm] = useState({
        title: initial?.title || '',
        amount: initial?.amount !== undefined ? String(initial.amount) : '',
        category: initial?.category || 'groceries',
        horizon: initial?.horizon || defaultHorizon || 'month',
        plannedDate: initial?.plannedDate || defaultDate || getTodayKey(),
        paymentMode: initial?.paymentMode || 'upi',
        priority: initial?.priority || 'normal',
        isRecurring: Boolean(initial?.isRecurring),
        notes: initial?.notes || '',
    });

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        const amount = parseFloat(form.amount);
        if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0) return;
        try {
            setSubmitting(true);
            const payload = {
                title: form.title.trim(),
                amount,
                category: form.category,
                horizon: form.horizon,
                plannedDate: form.plannedDate,
                paymentMode: form.paymentMode,
                priority: form.priority,
                isRecurring: form.isRecurring,
                notes: form.notes.trim(),
            };
            if (isEdit) {
                await api.future.update(initial.id, payload);
                notify('Future plan updated');
            } else {
                await api.future.create(payload);
                notify('Planned future expense!');
            }
            bumpData();
            onSaved?.();
            onClose();
        } catch (err) {
            notify(err.message || 'Could not save planned expense', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px]" onClick={onClose} />
            <div
                role="dialog"
                aria-modal="true"
                aria-label={isEdit ? 'Edit future expense' : 'Plan future expense'}
                className="relative z-10 w-full max-w-lg rounded-3xl liquid-panel overflow-hidden animate-fade-up max-h-[90vh] flex flex-col"
            >
                <div className="px-5 py-4 border-b border-line flex items-center justify-between">
                    <h2 className="text-base font-bold font-display text-t1">
                        {isEdit ? 'Edit Planned Expense' : 'Plan Future Expense'}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-8 w-8 rounded-full bg-hover flex items-center justify-center text-t2 hover:text-t1 cursor-pointer"
                        aria-label="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                        <div className="sm:col-span-3">
                            <Input
                                label="Title"
                                placeholder="e.g. Goa trip, Annual insurance..."
                                value={form.title}
                                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                                required
                                autoFocus
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Input
                                label={`Amount (${settings.currency})`}
                                type="number"
                                step="0.01"
                                min="0.01"
                                placeholder="0"
                                value={form.amount}
                                onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                                required
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Planned Date"
                            type="date"
                            value={form.plannedDate}
                            onChange={(e) => setForm((p) => ({ ...p, plannedDate: e.target.value }))}
                            required
                        />
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-t2">Horizon</label>
                            <SegmentedControl
                                value={form.horizon}
                                onChange={(v) => setForm((p) => ({ ...p, horizon: v }))}
                                options={HORIZON_OPTIONS}
                                className="w-full"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="block text-xs font-medium text-t2">Category</label>
                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-36 overflow-y-auto p-1 -mx-1">
                            {categories.map((cat) => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, category: cat.id }))}
                                    className={cn(
                                        'flex flex-col items-center gap-1 p-1.5 rounded-2xl border transition-all cursor-pointer',
                                        form.category === cat.id
                                            ? 'border-teal-500/60 bg-[var(--surface-active)]'
                                            : 'border-transparent hover:bg-hover',
                                    )}
                                >
                                    <CategoryBadge icon={cat.icon} color={cat.color} size="xs" />
                                    <span className="text-[10px] text-t2 truncate w-full text-center">
                                        {cat.label.split(' & ')[0]}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-t2">Priority</label>
                            <div className="flex gap-1.5">
                                {['essential', 'normal', 'optional'].map((pr) => (
                                    <button
                                        key={pr}
                                        type="button"
                                        onClick={() => setForm((p) => ({ ...p, priority: pr }))}
                                        className={cn(
                                            'flex-1 py-1.5 rounded-xl text-xs font-medium border capitalize transition-colors cursor-pointer',
                                            form.priority === pr
                                                ? PRIORITY_STYLES[pr]
                                                : 'border-line bg-field text-t3 hover:text-t1',
                                        )}
                                    >
                                        {pr}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-t2">Expected Wallet</label>
                            <div className="flex flex-wrap gap-1">
                                {PAYMENT_MODES.map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setForm((p) => ({ ...p, paymentMode: m.id }))}
                                        className={cn(
                                            'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer',
                                            form.paymentMode === m.id
                                                ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white border-transparent'
                                                : 'border-line bg-field text-t2',
                                        )}
                                    >
                                        {m.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <Toggle
                        checked={form.isRecurring}
                        onChange={(v) => setForm((p) => ({ ...p, isRecurring: v }))}
                        label="Recurring commitment"
                        description="Flags this item as fixed/expected when forecasting cashflow."
                    />

                    <div>
                        <label className="block text-xs font-medium text-t2 mb-1.5">Notes</label>
                        <textarea
                            rows={2}
                            value={form.notes}
                            onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                            placeholder="Optional estimate breakdown or reminder..."
                            className="w-full rounded-xl border border-line bg-field px-3.5 py-2 text-sm text-t1 placeholder:text-t3 focus:outline-none focus:ring-2 focus:ring-teal-500/35 resize-none"
                        />
                    </div>

                    <div className="pt-2 border-t border-line flex items-center justify-end gap-2">
                        <Button type="button" variant="ghost" pill onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" pill isLoading={submitting}>
                            {isEdit ? 'Save Changes' : 'Add to Forecast'}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const FutureItemRow = ({ item, formatCurrency, onConvert, onEdit, onToggleSkip, onDelete }) => (
    <div
        className={cn(
            'flex items-center justify-between gap-3 px-4 py-3 hover:bg-hover transition-colors',
            item.status === 'skipped' && 'opacity-55',
        )}
    >
        <div className="flex items-center gap-3 min-w-0">
            <CategoryBadge icon={item.categoryIcon} color={item.categoryColor} size="sm" />
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                    <p
                        className={cn(
                            'text-sm font-semibold text-t1 truncate',
                            item.status === 'completed' && 'line-through opacity-75',
                        )}
                    >
                        {item.title}
                    </p>
                    <span className={cn('text-[10px] px-1.5 py-0.5 rounded-full border capitalize font-medium', PRIORITY_STYLES[item.priority])}>
                        {item.priority}
                    </span>
                    {item.isRecurring && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded-full bg-field border border-line text-t3">
                            <Repeat className="w-2.5 h-2.5" />
                            Recurring
                        </span>
                    )}
                </div>
                <p className="text-xs text-t3 truncate">
                    {formatDate(item.plannedDate, 'dd MMM yyyy')} · {item.categoryLabel} · {item.paymentMode.toUpperCase()}
                    {item.notes ? ` · ${item.notes}` : ''}
                </p>
            </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm font-bold text-t1 tabular-nums">{formatCurrency(item.amount)}</span>
            {item.status === 'planned' ? (
                <button
                    type="button"
                    onClick={() => onConvert(item)}
                    className="p-1.5 rounded-lg text-emerald-500 hover:bg-emerald-500/12 cursor-pointer"
                    title="Mark paid & log actual expense"
                    aria-label="Log as expense"
                >
                    <CheckCircle2 className="w-4 h-4" />
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => onToggleSkip(item)}
                    className="p-1.5 rounded-lg text-t3 hover:text-t1 hover:bg-hover cursor-pointer"
                    title="Restore to planned"
                    aria-label="Restore"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                </button>
            )}
            {item.status === 'planned' && (
                <>
                    <button
                        type="button"
                        onClick={() => onEdit(item)}
                        className="p-1.5 rounded-lg text-t3 hover:text-t1 hover:bg-hover cursor-pointer"
                        title="Edit"
                        aria-label="Edit"
                    >
                        <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onToggleSkip(item)}
                        className="p-1.5 rounded-lg text-t3 hover:text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                        title="Skip item"
                        aria-label="Skip"
                    >
                        <Ban className="w-3.5 h-3.5" />
                    </button>
                </>
            )}
            <button
                type="button"
                onClick={() => onDelete(item)}
                className="p-1.5 rounded-lg text-t3 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                title="Delete"
                aria-label="Delete"
            >
                <Trash2 className="w-3.5 h-3.5" />
            </button>
        </div>
    </div>
);

const FuturePlanner = () => {
    const { formatCurrency, dataVersion, bumpData, notify } = useApp();
    const [horizon, setHorizon] = useState('month');
    const [forecast, setForecast] = useState(null);
    const [loading, setLoading] = useState(true);
    const [modalState, setModalState] = useState({ open: false, initial: null, defaultDate: getTodayKey() });

    const loadForecast = useCallback(async () => {
        try {
            setLoading(true);
            const res = await api.future.forecast();
            setForecast(res.data);
        } catch (err) {
            notify(err.message || 'Failed to load future plan', 'error');
        } finally {
            setLoading(false);
        }
    }, [notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadForecast();
        });
        return () => {
            cancelled = true;
        };
    }, [loadForecast, dataVersion]);

    const handleConvert = async (item) => {
        if (!window.confirm(`Log "${item.title}" (${formatCurrency(item.amount)}) as an actual expense?`)) return;
        try {
            await api.future.convert(item.id, { date: item.plannedDate, paymentMode: item.paymentMode });
            bumpData();
            notify(`Logged "${item.title}" to Timeline!`);
        } catch (err) {
            notify(err.message || 'Could not log expense', 'error');
        }
    };

    const handleToggleSkip = async (item) => {
        try {
            const nextStatus = item.status === 'planned' ? 'skipped' : 'planned';
            await api.future.update(item.id, { status: nextStatus });
            bumpData();
            notify(nextStatus === 'skipped' ? 'Item skipped' : 'Restored to planned', 'info');
        } catch (err) {
            notify(err.message || 'Failed to update status', 'error');
        }
    };

    const handleDelete = async (item) => {
        if (!window.confirm(`Remove "${item.title}" from Forecast?`)) return;
        try {
            await api.future.remove(item.id);
            bumpData();
            notify('Removed planned item', 'info');
        } catch (err) {
            notify(err.message || 'Failed to remove', 'error');
        }
    };

    const handleCopyToBudget = async (monthKey) => {
        try {
            const res = await api.future.copyToBudget({ monthKey });
            bumpData();
            notify(
                res.data.addedCount > 0
                    ? `Copied ${res.data.addedCount} item${res.data.addedCount === 1 ? '' : 's'} into ${monthKey} budget`
                    : `All planned items for ${monthKey} are already in Budgets`,
                res.data.addedCount > 0 ? 'success' : 'info',
            );
        } catch (err) {
            notify(err.message || 'Failed to copy to budget', 'error');
        }
    };

    const openAdd = (defaultDate = getTodayKey()) => {
        setModalState({ open: true, initial: null, defaultDate });
    };

    const chartData = useMemo(() => {
        if (!forecast) return [];
        if (horizon === 'day') {
            return forecast.days.map((d) => ({ name: d.label, Planned: d.plannedAmount, Recurring: d.recurringAmount }));
        }
        if (horizon === 'week') {
            return forecast.weeks.map((w) => ({ name: w.label, Planned: w.plannedAmount, Recurring: w.recurringAmount }));
        }
        if (horizon === 'month') {
            return forecast.months.map((m) => ({ name: m.shortLabel, Planned: m.plannedAmount, Recurring: m.recurringAmount }));
        }
        return forecast.years.map((y) => ({ name: y.year, Planned: y.plannedAmount, Recurring: y.recurringAnnual }));
    }, [forecast, horizon]);

    if (loading && !forecast) {
        return <div className="py-24 text-center text-xs text-t3">Building your future plan...</div>;
    }
    if (!forecast) return null;

    const { summary } = forecast;
    const activeHorizonLabel = HORIZON_OPTIONS.find((h) => h.value === horizon)?.label || 'Month';

    return (
        <div className="space-y-6 animate-fade-up">
            <Breadcrumbs
                items={[
                    { label: 'Overview', to: '/' },
                    {
                        label: 'Forecast',
                        to: '/future',
                        onClick: () => setHorizon('month'),
                    },
                    { label: activeHorizonLabel },
                ]}
            />

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Forecast</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Forecast and schedule upcoming expenses across days, weeks, months, and years.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <SegmentedControl value={horizon} onChange={setHorizon} options={HORIZON_OPTIONS} />
                    <Button pill size="sm" onClick={() => openAdd()}>
                        <Plus className="w-4 h-4" />
                        Plan Expense
                    </Button>
                </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] uppercase tracking-wider text-t3 font-semibold">Planned Total</p>
                    <p className="text-xl sm:text-2xl font-bold font-display text-t1 tabular-nums mt-1">
                        {formatCurrency(summary.totalPlanned)}
                    </p>
                    <p className="text-xs text-t3 mt-0.5">{summary.itemCount} upcoming item{summary.itemCount === 1 ? '' : 's'}</p>
                </Card>
                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] uppercase tracking-wider text-t3 font-semibold">Recurring / Mo</p>
                    <p className="text-xl sm:text-2xl font-bold font-display text-blue-500 tabular-nums mt-1">
                        {formatCurrency(summary.monthlyRecurringTotal)}
                    </p>
                    <p className="text-xs text-t3 mt-0.5">Auto-projected bills & SIPs</p>
                </Card>
                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] uppercase tracking-wider text-t3 font-semibold">Essential vs Optional</p>
                    <p className="text-xl sm:text-2xl font-bold font-display text-t1 tabular-nums mt-1">
                        {formatCurrency(summary.totalEssential)}
                    </p>
                    <p className="text-xs text-amber-500 mt-0.5 tabular-nums">
                        {formatCurrency(summary.totalOptional)} optional
                    </p>
                </Card>
                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] uppercase tracking-wider text-t3 font-semibold">12-Mo Net Surplus</p>
                    <p
                        className={cn(
                            'text-xl sm:text-2xl font-bold font-display tabular-nums mt-1',
                            summary.next12MonthsSurplus >= 0 ? 'text-emerald-500' : 'text-rose-500',
                        )}
                    >
                        {formatCurrency(summary.next12MonthsSurplus)}
                    </p>
                    <p className="text-xs text-t3 mt-0.5 tabular-nums">
                        vs {formatCurrency(summary.next12MonthsOutflow)} outflow
                    </p>
                </Card>
            </div>

            {/* Outflow Projection Chart */}
            <Card className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-sm font-bold font-display text-t1 flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-teal-500" />
                        {activeHorizonLabel} Cashflow Projection
                    </h2>
                    <div className="flex items-center gap-3 text-[11px] text-t3">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-teal-500" />
                            Planned
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                            Recurring
                        </span>
                    </div>
                </div>
                <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--grid-line)" vertical={false} />
                            <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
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
                            <Bar dataKey="Recurring" stackId="a" fill="#3B82F6" radius={[0, 0, 4, 4]} isAnimationActive={false} />
                            <Bar dataKey="Planned" stackId="a" fill="#14B8A6" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </Card>

            {/* Day View (Next 14 Days) */}
            {horizon === 'day' && (
                <div className="space-y-4">
                    <div className="scroll-strip gap-2.5 pb-1">
                        {forecast.days.map((d) => (
                            <button
                                key={d.date}
                                type="button"
                                onClick={() => openAdd(d.date)}
                                className={cn(
                                    'min-w-[108px] p-3 rounded-2xl border text-left transition-all shrink-0 cursor-pointer',
                                    d.totalOutflow > 0
                                        ? 'border-teal-500/35 bg-[var(--surface-active)] hover:border-teal-500/60'
                                        : 'border-line bg-field hover:bg-hover',
                                )}
                            >
                                <p className="text-[11px] font-semibold text-t3">{d.shortDay} · {d.monthShort}</p>
                                <p className="text-lg font-bold font-display text-t1 leading-tight">{d.dayNum}</p>
                                <p className={cn('text-xs font-semibold tabular-nums mt-1', d.totalOutflow > 0 ? 'text-teal-500' : 'text-t3')}>
                                    {d.totalOutflow > 0 ? formatCurrency(d.totalOutflow) : 'Clear'}
                                </p>
                            </button>
                        ))}
                    </div>

                    <Card className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                        {forecast.days.filter((d) => d.items.length > 0 || d.recurringDue.length > 0).length === 0 ? (
                            <div className="p-10 text-center space-y-2">
                                <Calendar className="w-7 h-7 text-t3 mx-auto" />
                                <p className="text-sm font-semibold text-t1">No daily expenses planned for the next 14 days</p>
                                <p className="text-xs text-t3">Click any day chip above or &ldquo;Plan Expense&rdquo; to schedule groceries, bills, or errands.</p>
                            </div>
                        ) : (
                            forecast.days
                                .filter((d) => d.items.length > 0 || d.recurringDue.length > 0)
                                .map((d) => (
                                    <div key={d.date}>
                                        <div className="px-4 py-2.5 bg-field/60 flex items-center justify-between text-xs">
                                            <span className="font-semibold text-t1">{d.label} · {formatDate(d.date, 'dd MMM yyyy')}</span>
                                            <span className="font-bold text-t2 tabular-nums">{formatCurrency(d.totalOutflow)}</span>
                                        </div>
                                        <div className="divide-y divide-[var(--border-subtle)]">
                                            {d.recurringDue.map((r) => (
                                                <div key={`rec-${r.id}`} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                                                    <span className="flex items-center gap-2 text-t2">
                                                        <Repeat className="w-3.5 h-3.5 text-blue-500" />
                                                        <span className="font-medium text-t1">{r.title}</span>
                                                        <span className="px-1.5 py-0.5 rounded-full bg-blue-500/12 text-blue-500 text-[10px]">Recurring Bill</span>
                                                    </span>
                                                    <span className="font-bold text-t1 tabular-nums">{formatCurrency(r.amount)}</span>
                                                </div>
                                            ))}
                                            {d.items.map((item) => (
                                                <FutureItemRow
                                                    key={item.id}
                                                    item={item}
                                                    formatCurrency={formatCurrency}
                                                    onConvert={handleConvert}
                                                    onEdit={(x) => setModalState({ open: true, initial: x, defaultDate: x.plannedDate })}
                                                    onToggleSkip={handleToggleSkip}
                                                    onDelete={handleDelete}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                ))
                        )}
                    </Card>
                </div>
            )}

            {/* Week View (Next 8 Weeks) */}
            {horizon === 'week' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {forecast.weeks.map((w) => {
                        const essPct = w.plannedAmount > 0 ? (w.essentialAmount / w.plannedAmount) * 100 : 0;
                        return (
                            <Card key={w.startDate} className="overflow-hidden flex flex-col">
                                <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-bold font-display text-t1">{w.label}</p>
                                        <p className="text-xs text-t3">{w.rangeLabel}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-base font-bold text-t1 tabular-nums">{formatCurrency(w.totalOutflow)}</p>
                                        <button
                                            type="button"
                                            onClick={() => openAdd(w.startDate)}
                                            className="text-[11px] font-medium text-teal-500 hover:underline cursor-pointer"
                                        >
                                            + Plan item
                                        </button>
                                    </div>
                                </div>
                                <div className="p-4 space-y-3 flex-1">
                                    <div className="flex justify-between text-[11px] text-t3 tabular-nums">
                                        <span>Planned: {formatCurrency(w.plannedAmount)}</span>
                                        <span>Recurring: {formatCurrency(w.recurringAmount)}</span>
                                    </div>
                                    {w.plannedAmount > 0 && (
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-[11px] text-t3 tabular-nums">
                                                <span>Essential share</span>
                                                <span className="font-medium text-t2">{Math.round(essPct)}%</span>
                                            </div>
                                            <LiquidProgress
                                                value={essPct}
                                                tone="brand"
                                                height="h-1.5"
                                                aria-label={`Essential share ${Math.round(essPct)}%`}
                                            />
                                        </div>
                                    )}
                                    {w.items.length === 0 ? (
                                        <p className="text-xs text-t3 py-2">No one-off plans yet this week.</p>
                                    ) : (
                                        <div className="divide-y divide-[var(--border-subtle)] -mx-4 -mb-4">
                                            {w.items.map((item) => (
                                                <FutureItemRow
                                                    key={item.id}
                                                    item={item}
                                                    formatCurrency={formatCurrency}
                                                    onConvert={handleConvert}
                                                    onEdit={(x) => setModalState({ open: true, initial: x, defaultDate: x.plannedDate })}
                                                    onToggleSkip={handleToggleSkip}
                                                    onDelete={handleDelete}
                                                />
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Month View (Next 12 Months) */}
            {horizon === 'month' && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {forecast.months.map((m) => {
                        const usedPct = m.income > 0 ? (m.totalOutflow / m.income) * 100 : 0;
                        return (
                            <Card key={m.monthKey} className="p-5 flex flex-col gap-3.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-base font-bold font-display text-t1">{m.label}</p>
                                        <p className="text-xs text-t3 tabular-nums">
                                            {m.items.length} planned · Income {formatCurrency(m.income)}
                                        </p>
                                    </div>
                                    <span
                                        className={cn(
                                            'text-xs font-bold tabular-nums px-2 py-0.5 rounded-full',
                                            m.projectedSurplus >= 0
                                                ? 'bg-emerald-500/15 text-emerald-500'
                                                : 'bg-rose-500/15 text-rose-500',
                                        )}
                                    >
                                        {m.projectedSurplus >= 0 ? '+' : ''}
                                        {formatCurrency(m.projectedSurplus)}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div className="rounded-xl bg-field border border-line p-2.5">
                                        <p className="text-[10px] text-t3 uppercase">Planned</p>
                                        <p className="font-bold text-teal-500 tabular-nums mt-0.5">{formatCurrency(m.plannedAmount)}</p>
                                    </div>
                                    <div className="rounded-xl bg-field border border-line p-2.5">
                                        <p className="text-[10px] text-t3 uppercase">Recurring</p>
                                        <p className="font-bold text-blue-500 tabular-nums mt-0.5">{formatCurrency(m.recurringAmount)}</p>
                                    </div>
                                </div>

                                {m.income > 0 && (
                                    <LiquidProgress
                                        value={usedPct}
                                        tone={usedPct > 100 ? 'alert' : usedPct >= 80 ? 'caution' : 'positive'}
                                        height="h-2"
                                    />
                                )}

                                {m.items.slice(0, 3).map((item) => (
                                    <div key={item.id} className="flex items-center justify-between text-xs gap-2">
                                        <span className="truncate text-t2">{item.title}</span>
                                        <span className="font-semibold text-t1 tabular-nums shrink-0">{formatCurrency(item.amount)}</span>
                                    </div>
                                ))}
                                {m.items.length > 3 && (
                                    <p className="text-[11px] font-medium text-accent">
                                        +{m.items.length - 3} more planned item{m.items.length - 3 === 1 ? '' : 's'}
                                    </p>
                                )}

                                <div className="mt-auto pt-2 border-t border-line flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        onClick={() => openAdd(`${m.monthKey}-01`)}
                                        className="text-xs font-semibold text-teal-500 hover:underline cursor-pointer"
                                    >
                                        + Plan item
                                    </button>
                                    {m.items.some((x) => x.status === 'planned') && (
                                        <button
                                            type="button"
                                            onClick={() => handleCopyToBudget(m.monthKey)}
                                            className="inline-flex items-center gap-1 text-xs font-medium text-t2 hover:text-t1 cursor-pointer"
                                        >
                                            Copy to Budget
                                            <ArrowRight className="w-3 h-3" />
                                        </button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Year View */}
            {horizon === 'year' && (
                <div className="space-y-5">
                    {forecast.years.map((y) => (
                        <Card key={y.year} className="overflow-hidden">
                            <div className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h3 className="text-lg font-bold font-display text-t1 flex items-center gap-2">
                                        <CalendarRange className="w-4.5 h-4.5 text-teal-500" />
                                        {y.year} Annual Roadmap
                                    </h3>
                                    <p className="text-xs text-t3 tabular-nums">
                                        Recurring {formatCurrency(y.recurringAnnual)} · One-off {formatCurrency(y.plannedAmount)} · Annual income {formatCurrency(y.incomeAnnual)}
                                    </p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span
                                        className={cn(
                                            'text-sm font-bold tabular-nums px-3 py-1 rounded-full',
                                            y.projectedSurplus >= 0
                                                ? 'bg-emerald-500/15 text-emerald-500'
                                                : 'bg-rose-500/15 text-rose-500',
                                        )}
                                    >
                                        {y.projectedSurplus >= 0 ? 'Surplus ' : 'Gap '}
                                        {formatCurrency(Math.abs(y.projectedSurplus))}
                                    </span>
                                    <Button pill size="sm" variant="secondary" onClick={() => openAdd(`${y.year}-01-15`)}>
                                        <Plus className="w-3.5 h-3.5" />
                                        Add
                                    </Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)] border-b border-line">
                                {y.quarters.map((q) => (
                                    <div key={q.quarter} className="p-4">
                                        <p className="text-[11px] font-semibold text-t3 uppercase">{q.quarter}</p>
                                        <p className="text-base font-bold text-t1 tabular-nums mt-0.5">{formatCurrency(q.amount)}</p>
                                        <p className="text-[11px] text-t3">{q.count} planned item{q.count === 1 ? '' : 's'}</p>
                                    </div>
                                ))}
                            </div>

                            {y.items.length === 0 ? (
                                <p className="p-6 text-center text-xs text-t3">
                                    No annual milestones planned for {y.year} yet (trips, insurance renewals, upgrades).
                                </p>
                            ) : (
                                <div className="divide-y divide-[var(--border-subtle)]">
                                    {y.items.map((item) => (
                                        <FutureItemRow
                                            key={item.id}
                                            item={item}
                                            formatCurrency={formatCurrency}
                                            onConvert={handleConvert}
                                            onEdit={(x) => setModalState({ open: true, initial: x, defaultDate: x.plannedDate })}
                                            onToggleSkip={handleToggleSkip}
                                            onDelete={handleDelete}
                                        />
                                    ))}
                                </div>
                            )}
                        </Card>
                    ))}
                </div>
            )}

            {/* Complete Future Items Register (visible under Day/Month for quick edit of long-range items) */}
            {forecast.items.length > 0 && (horizon === 'day' || horizon === 'month') && (
                <Card className="overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-line flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-t3 flex items-center gap-2">
                            <CalendarDays className="w-3.5 h-3.5" />
                            All Scheduled Future Expenses ({forecast.items.length})
                        </h3>
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                        {forecast.items.map((item) => (
                            <FutureItemRow
                                key={item.id}
                                item={item}
                                formatCurrency={formatCurrency}
                                onConvert={handleConvert}
                                onEdit={(x) => setModalState({ open: true, initial: x, defaultDate: x.plannedDate })}
                                onToggleSkip={handleToggleSkip}
                                onDelete={handleDelete}
                            />
                        ))}
                    </div>
                </Card>
            )}

            <FutureExpenseModal
                key={modalState.initial?.id || `new-${modalState.defaultDate}-${modalState.open}`}
                open={modalState.open}
                initial={modalState.initial}
                defaultHorizon={horizon}
                defaultDate={modalState.defaultDate}
                onClose={() => setModalState((p) => ({ ...p, open: false, initial: null }))}
            />
        </div>
    );
};

export default FuturePlanner;
