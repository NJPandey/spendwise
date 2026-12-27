import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronDown, Trash2 } from 'lucide-react';
import Button from './ui/Button';
import Input from './ui/Input';
import Toggle from './ui/Toggle';
import CategoryBadge from './CategoryBadge';
import { PAYMENT_MODES } from '../utils/constants';
import { getTodayKey } from '../utils/format';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { cn } from '../utils/cn';

const AMOUNT_PRESETS = [100, 250, 500, 1000, 2500];

const ExpenseDrawerForm = ({ initialData, onClose }) => {
    const isEdit = Boolean(initialData?.id);
    const { categories, categoryMap, settings, formatCurrency, bumpData, notify } = useApp();

    const [form, setForm] = useState({
        title: initialData?.title || '',
        amount: initialData?.amount !== undefined ? String(initialData.amount) : '',
        category: initialData?.category || 'dining',
        date: initialData?.date || getTodayKey(),
        paymentMode: initialData?.paymentMode || 'upi',
        isFixed: Boolean(initialData?.isFixed),
        notes: initialData?.notes || '',
    });
    const [showMore, setShowMore] = useState(
        Boolean(initialData?.notes || initialData?.isFixed),
    );
    const [submitting, setSubmitting] = useState(false);
    const [budgetHint, setBudgetHint] = useState(null);
    const activeCatRef = useRef(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            activeCatRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' });
        }, 40);
        return () => clearTimeout(timer);
    }, []);

    const monthKey = form.date ? form.date.slice(0, 7) : '';

    useEffect(() => {
        let active = true;
        if (!monthKey || !form.category) return undefined;
        api.plans
            .get(monthKey)
            .then((res) => {
                if (active) setBudgetHint(res.data.categoryBudgets.find((b) => b.categoryId === form.category) || null);
            })
            .catch(() => active && setBudgetHint(null));
        return () => {
            active = false;
        };
    }, [monthKey, form.category]);

    const selectedCat = categoryMap.get(form.category);

    const handleQuickAmount = (delta) => {
        const cur = parseFloat(form.amount) || 0;
        setForm((p) => ({ ...p, amount: String(cur + delta) }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const amount = parseFloat(form.amount);
        if (!Number.isFinite(amount) || amount <= 0) return;
        const resolvedTitle = form.title.trim() || selectedCat?.label || 'Expense';

        try {
            setSubmitting(true);
            const payload = {
                title: resolvedTitle,
                amount,
                category: form.category,
                date: form.date,
                paymentMode: form.paymentMode,
                isFixed: form.isFixed,
                notes: form.notes.trim(),
            };
            if (isEdit) {
                await api.expenses.update(initialData.id, payload);
                notify('Transaction updated');
            } else {
                await api.expenses.create(payload);
                notify('Expense saved!');
            }
            bumpData();
            onClose();
        } catch (err) {
            notify(err.message || 'Could not save expense', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async () => {
        if (!isEdit) return;
        if (!window.confirm(`Delete "${initialData.title}" (${formatCurrency(initialData.amount)})?`)) return;
        try {
            setSubmitting(true);
            await api.expenses.remove(initialData.id);
            bumpData();
            notify('Transaction deleted', 'info');
            onClose();
        } catch (err) {
            notify(err.message || 'Could not delete', 'error');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
                {/* Big tactile amount + Spendee preset chips */}
                <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-t2">Amount ({settings.currency})</label>
                        {selectedCat && (
                            <span className="text-[11px] font-medium text-t3">{selectedCat.label}</span>
                        )}
                    </div>
                    <div className="relative">
                        <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            autoFocus
                            placeholder="0"
                            value={form.amount}
                            onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))}
                            className="w-full h-15 rounded-2xl border border-line bg-field pl-4 pr-11 text-3xl font-bold text-t1 tabular-nums placeholder:text-t3/50 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500/60"
                        />
                        {form.amount && (
                            <button
                                type="button"
                                onClick={() => setForm((p) => ({ ...p, amount: '' }))}
                                className="absolute right-3 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full bg-hover flex items-center justify-center text-t3 hover:text-t1 cursor-pointer"
                                aria-label="Clear amount"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                    <div className="scroll-strip gap-1.5 pb-0.5">
                        {AMOUNT_PRESETS.map((amt) => (
                            <button
                                key={amt}
                                type="button"
                                onClick={() => handleQuickAmount(amt)}
                                className="px-3 py-1 rounded-full text-xs font-medium border border-line bg-hover hover:bg-[var(--surface-active)] hover:border-teal-500/40 text-t2 hover:text-t1 tabular-nums transition-colors cursor-pointer shrink-0"
                            >
                                +{amt}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Spendee-style Visual Category Quick-Pick Grid */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-medium text-t2">Category</label>
                        {budgetHint && budgetHint.planned > 0 && (
                            <span
                                className={cn(
                                    'text-[11px] font-medium tabular-nums',
                                    budgetHint.remaining < 0
                                        ? 'text-rose-500'
                                        : budgetHint.utilizationPct >= 80
                                          ? 'text-amber-500'
                                          : 'text-emerald-500',
                                )}
                            >
                                {budgetHint.remaining >= 0
                                    ? `${formatCurrency(budgetHint.remaining)} left`
                                    : `${formatCurrency(Math.abs(budgetHint.remaining))} over`}
                            </span>
                        )}
                    </div>
                    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-44 overflow-y-auto p-1 -mx-1">
                        {categories.map((cat) => {
                            const active = form.category === cat.id;
                            return (
                                <button
                                    key={cat.id}
                                    ref={active ? activeCatRef : null}
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, category: cat.id }))}
                                    className={cn(
                                        'flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer',
                                        active
                                            ? 'border-teal-500/60 bg-[var(--surface-active)] scale-[1.02]'
                                            : 'border-transparent hover:bg-hover',
                                    )}
                                >
                                    <CategoryBadge icon={cat.icon} color={cat.color} size="sm" />
                                    <span className="text-[10px] font-medium text-t2 leading-tight text-center line-clamp-1 w-full">
                                        {cat.label.split(' & ')[0]}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Title + Date */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                    <div className="sm:col-span-3">
                        <Input
                            label="Note / Title (optional)"
                            placeholder={selectedCat ? `Defaults to ${selectedCat.label}` : 'e.g. Morning coffee, Groceries...'}
                            value={form.title}
                            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <Input
                            label="Date"
                            type="date"
                            value={form.date}
                            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                            required
                        />
                    </div>
                </div>

                {/* Tactile Wallet / Payment Mode Pills */}
                <div className="space-y-2">
                    <label className="text-xs font-medium text-t2">Wallet</label>
                    <div className="flex flex-wrap gap-1.5">
                        {PAYMENT_MODES.map((m) => {
                            const active = form.paymentMode === m.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setForm((p) => ({ ...p, paymentMode: m.id }))}
                                    className={cn(
                                        'px-3.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer',
                                        active
                                            ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white border-transparent shadow-sm'
                                            : 'border-line bg-field text-t2 hover:text-t1',
                                    )}
                                >
                                    {m.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Progressive Disclosure Toggle */}
                <button
                    type="button"
                    onClick={() => setShowMore((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-t3 hover:text-t1 cursor-pointer"
                >
                    <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showMore && 'rotate-180')} />
                    {showMore ? 'Fewer options' : 'More options (fixed bill, memo)'}
                </button>

                {showMore && (
                    <div className="space-y-4 pt-1 animate-fade-in">
                        <Toggle
                            checked={form.isFixed}
                            onChange={(val) => setForm((p) => ({ ...p, isFixed: val }))}
                            label="Fixed recurring bill"
                            description="Prevents rent/EMIs/SIPs from skewing daily projections."
                        />
                        <div>
                            <label className="block text-xs font-medium text-t2 mb-1.5">Memo</label>
                            <textarea
                                rows={2}
                                value={form.notes}
                                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                                placeholder="Receipt details or split note..."
                                className="w-full rounded-xl border border-line bg-field px-3.5 py-2 text-sm text-t1 placeholder:text-t3 focus:outline-none focus:ring-2 focus:ring-teal-500/35 resize-none"
                            />
                        </div>
                    </div>
                )}
            </div>

            <div className="px-5 py-4 border-t border-line bg-[var(--surface-solid)]/80 flex items-center justify-between gap-3">
                {isEdit ? (
                    <Button type="button" variant="ghost" size="sm" onClick={handleDelete} className="text-rose-500 hover:bg-rose-500/10">
                        <Trash2 className="w-4 h-4" />
                        Delete
                    </Button>
                ) : (
                    <span />
                )}
                <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" pill onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" pill isLoading={submitting}>
                        {isEdit ? 'Update' : 'Save Expense'}
                    </Button>
                </div>
            </div>
        </form>
    );
};

export const ExpenseDrawer = ({ open, initialData, onClose }) => {
    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;
    const isEdit = Boolean(initialData?.id);

    return createPortal(
        <div className="fixed inset-0 z-[120] flex justify-end items-end md:items-stretch">
            <div
                className="absolute inset-0 bg-black/55 backdrop-blur-[3px] animate-fade-in"
                onClick={onClose}
            />
            <div
                role="dialog"
                aria-modal="true"
                aria-label={isEdit ? 'Edit transaction' : 'Add transaction'}
                className="relative z-10 w-full md:max-w-[460px] max-h-[92vh] md:max-h-full rounded-t-3xl md:rounded-none md:rounded-l-3xl liquid-panel flex flex-col overflow-hidden animate-drawer-bottom md:animate-drawer-right"
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                    <h2 className="text-base font-bold font-display text-t1">
                        {isEdit ? 'Edit Transaction' : 'Quick Add'}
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
                <ExpenseDrawerForm key={initialData?.id || 'new'} initialData={initialData} onClose={onClose} />
            </div>
        </div>,
        document.body,
    );
};
