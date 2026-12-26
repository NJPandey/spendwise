import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save } from 'lucide-react';
import Card from './ui/Card';
import Input from './ui/Input';
import Select from './ui/Select';
import Button from './ui/Button';
import { CategoryIcon } from './CategoryIcon';
import { PAYMENT_MODES } from '../utils/constants';
import { getTodayKey } from '../utils/format';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';

const ExpenseForm = ({ initialData, onSubmit, isSubmitting, title = 'Add Expense', submitLabel = 'Save Expense' }) => {
    const navigate = useNavigate();
    const { groupedSelectOptions, categoryMap, formatCurrency, settings } = useApp();

    const [formData, setFormData] = useState({
        title: initialData?.title || '',
        amount: initialData?.amount !== undefined ? String(initialData.amount) : '',
        category: initialData?.category || 'dining',
        paymentMode: initialData?.paymentMode || 'upi',
        date: initialData?.date || getTodayKey(),
        notes: initialData?.notes || '',
        isFixed: initialData?.isFixed || false,
    });
    const [budgetHint, setBudgetHint] = useState(null);

    const monthKey = formData.date ? formData.date.slice(0, 7) : '';

    useEffect(() => {
        let active = true;
        if (!monthKey || !formData.category) return undefined;
        api.plans
            .get(monthKey)
            .then((res) => {
                if (!active) return;
                const row = res.data.categoryBudgets.find((b) => b.categoryId === formData.category);
                setBudgetHint(row || null);
            })
            .catch(() => {
                if (active) setBudgetHint(null);
            });
        return () => {
            active = false;
        };
    }, [monthKey, formData.category]);

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value,
        }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit({
            title: formData.title.trim(),
            amount: parseFloat(formData.amount),
            category: formData.category,
            paymentMode: formData.paymentMode,
            date: formData.date,
            notes: formData.notes.trim(),
            isFixed: formData.isFixed,
        });
    };

    const selectedCat = categoryMap.get(formData.category);

    return (
        <Card className="max-w-2xl mx-auto p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6 gap-4">
                <h2 className="text-xl font-bold font-display text-t1">{title}</h2>
                {selectedCat && (
                    <span
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border border-line text-t1"
                        style={{ backgroundColor: `${selectedCat.color}20` }}
                    >
                        <CategoryIcon name={selectedCat.icon} className="w-3.5 h-3.5" style={{ color: selectedCat.color }} />
                        {selectedCat.label}
                    </span>
                )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
                <Input
                    label="Title"
                    name="title"
                    placeholder="e.g. Monthly Groceries, Metro Card, Coffee..."
                    value={formData.title}
                    onChange={handleChange}
                    required
                    autoFocus
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <Input
                        label={`Amount (${settings.currency})`}
                        name="amount"
                        type="number"
                        placeholder="0.00"
                        step="0.01"
                        min="0.01"
                        value={formData.amount}
                        onChange={handleChange}
                        required
                    />

                    <Input
                        label="Date"
                        name="date"
                        type="date"
                        value={formData.date}
                        onChange={handleChange}
                        required
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                        <Select
                            label="Category"
                            name="category"
                            value={formData.category}
                            onChange={handleChange}
                            groups={groupedSelectOptions}
                        />
                        {budgetHint && budgetHint.planned > 0 && (
                            <p
                                className={`mt-1.5 text-xs ${
                                    budgetHint.remaining < 0
                                        ? 'text-rose-500'
                                        : budgetHint.utilizationPct >= 80
                                          ? 'text-amber-500'
                                          : 'text-emerald-500'
                                }`}
                            >
                                {budgetHint.remaining >= 0
                                    ? `${formatCurrency(budgetHint.remaining)} left of ${formatCurrency(budgetHint.planned)} budget for ${monthKey}`
                                    : `Over budget by ${formatCurrency(Math.abs(budgetHint.remaining))} (planned ${formatCurrency(budgetHint.planned)})`}
                            </p>
                        )}
                    </div>

                    <Select
                        label="Wallet"
                        name="paymentMode"
                        value={formData.paymentMode}
                        onChange={handleChange}
                        options={PAYMENT_MODES.map((p) => ({ value: p.id, label: p.label }))}
                    />
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-field border border-line cursor-pointer hover:bg-hover transition-colors">
                    <input
                        type="checkbox"
                        name="isFixed"
                        checked={formData.isFixed}
                        onChange={handleChange}
                        className="mt-0.5 h-4 w-4 accent-teal-500 rounded"
                    />
                    <div>
                        <span className="text-sm font-medium text-t1">Fixed expense (rent, EMI, bill, SIP)</span>
                        <p className="text-xs text-t3 mt-0.5">
                            Helps keep month-end projections accurate.
                        </p>
                    </div>
                </label>

                <div>
                    <label className="block text-xs font-medium text-t2 mb-1.5">Notes (Optional)</label>
                    <textarea
                        name="notes"
                        rows={3}
                        className="flex w-full rounded-xl border border-line bg-field px-3.5 py-2.5 text-sm text-t1 placeholder:text-t3 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500/60 transition-all duration-200 resize-none"
                        placeholder="Add merchant, split note, or context..."
                        value={formData.notes}
                        onChange={handleChange}
                    />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3">
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => navigate(-1)}
                        disabled={isSubmitting}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="submit"
                        isLoading={isSubmitting}
                        className="w-full sm:w-auto min-w-[140px]"
                    >
                        <Save className="w-4 h-4 mr-2" />
                        {submitLabel}
                    </Button>
                </div>
            </form>
        </Card>
    );
};

export default ExpenseForm;
