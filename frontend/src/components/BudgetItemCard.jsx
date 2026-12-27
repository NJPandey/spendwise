import React, { useState } from 'react';
import {
    ChevronDown,
    ChevronUp,
    Phone,
    Mail,
    MapPin,
    Plus,
    Trash2,
    Save,
    Wallet,
    ListChecks,
    Store,
} from 'lucide-react';
import Button from './ui/Button';
import { cn } from '../utils/cn';

const STATUS_META = {
    planned: { label: 'Planned', cls: 'bg-slate-500/15 text-t2' },
    booked: { label: 'Booked', cls: 'bg-blue-500/15 text-blue-500' },
    deposit_paid: { label: 'Token Paid', cls: 'bg-amber-500/15 text-amber-500' },
    paid: { label: 'Paid in Full', cls: 'bg-emerald-500/15 text-emerald-500' },
};

const fmtMoney = (n, currency = 'INR') =>
    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(Number(n) || 0));

const makeLocalId = () =>
    globalThis.crypto?.randomUUID ? crypto.randomUUID() : `li_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const sanitizeTel = (phone) => String(phone || '').replace(/[^\d+\-() ]/g, '').trim();
const sanitizeMailto = (email) => {
    const trimmed = String(email || '').trim();
    if (!/^[^\s@?]+@[^\s@?]+\.[^\s@?]+$/.test(trimmed)) return '';
    return encodeURIComponent(trimmed);
};

const toDraft = (item) => ({
    title: item.title || '',
    category: item.category || '',
    plannedAmount: String(item.plannedAmount ?? 0),
    actualAmount: String(item.actualAmount ?? 0),
    advanceAmount: String(item.advanceAmount ?? 0),
    advancePaidDate: item.advancePaidDate || '',
    advanceMode: item.advanceMode || 'upi',
    dueDate: item.dueDate || '',
    vendorName: item.vendorName || '',
    vendorPhone: item.vendorPhone || '',
    vendorEmail: item.vendorEmail || '',
    vendorAddress: item.vendorAddress || '',
    status: item.status || 'planned',
    assignedTo: item.assignedTo || '',
    notes: item.notes || '',
    lineItems: Array.isArray(item.lineItems) ? item.lineItems.map((l) => ({ ...l })) : [],
});

const BudgetItemCard = ({ item, currency = 'INR', defaultOpen = false, onSave, onDelete }) => {
    const [open, setOpen] = useState(defaultOpen);
    const [saving, setSaving] = useState(false);
    const [syncedItem, setSyncedItem] = useState(item);
    const [draft, setDraft] = useState(() => toDraft(item));
    const [newLine, setNewLine] = useState({ name: '', qty: '1', unitPrice: '', notes: '' });

    if (item !== syncedItem) {
        setSyncedItem(item);
        setDraft(toDraft(item));
    }

    const plannedNum = Number(draft.plannedAmount) || 0;
    const actualNum = Number(draft.actualAmount) || 0;
    const advanceNum = Number(draft.advanceAmount) || 0;
    const effectiveTotal = actualNum > 0 ? actualNum : plannedNum;
    const balanceDue = Math.max(0, effectiveTotal - advanceNum);
    const breakdownTotal = draft.lineItems.reduce(
        (sum, l) => sum + (Number(l.qty) || 1) * (Number(l.unitPrice) || 0),
        0,
    );
    const statusMeta = STATUS_META[item.status] || STATUS_META.planned;

    const handleAddLine = () => {
        if (!newLine.name.trim()) return;
        setDraft((prev) => ({
            ...prev,
            lineItems: [
                ...prev.lineItems,
                {
                    id: makeLocalId(),
                    name: newLine.name.trim(),
                    qty: Math.max(0.01, Number(newLine.qty) || 1),
                    unitPrice: Math.max(0, Number(newLine.unitPrice) || 0),
                    notes: newLine.notes.trim(),
                },
            ],
        }));
        setNewLine({ name: '', qty: '1', unitPrice: '', notes: '' });
    };

    const handleUpdateLine = (id, key, val) => {
        setDraft((prev) => ({
            ...prev,
            lineItems: prev.lineItems.map((l) => (l.id === id ? { ...l, [key]: val } : l)),
        }));
    };

    const handleRemoveLine = (id) => {
        setDraft((prev) => ({
            ...prev,
            lineItems: prev.lineItems.filter((l) => l.id !== id),
        }));
    };

    const handleSave = async () => {
        if (!draft.title.trim()) return;
        try {
            setSaving(true);
            await onSave(item.id, {
                title: draft.title.trim(),
                category: draft.category.trim() || item.category,
                plannedAmount: Math.max(0, Number(draft.plannedAmount) || 0),
                actualAmount: Math.max(0, Number(draft.actualAmount) || 0),
                advanceAmount: Math.max(0, Number(draft.advanceAmount) || 0),
                advancePaidDate: draft.advancePaidDate || null,
                advanceMode: draft.advanceMode,
                dueDate: draft.dueDate || null,
                vendorName: draft.vendorName.trim(),
                vendorPhone: draft.vendorPhone.trim(),
                vendorEmail: draft.vendorEmail.trim(),
                vendorAddress: draft.vendorAddress.trim(),
                status: draft.status,
                assignedTo: draft.assignedTo.trim(),
                notes: draft.notes.trim(),
                lineItems: draft.lineItems.map((l) => ({
                    id: l.id,
                    name: String(l.name || '').trim(),
                    qty: Math.max(0.01, Number(l.qty) || 1),
                    unitPrice: Math.max(0, Number(l.unitPrice) || 0),
                    notes: String(l.notes || '').trim(),
                })),
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={cn('rounded-2xl border transition-colors', open ? 'border-teal-500/40 bg-field/80' : 'border-line bg-field/40 hover:bg-hover/40')}>
            {/* Header Summary Row */}
            <div className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => setOpen((v) => !v)}
                    aria-expanded={open}
                    aria-label={`${open ? 'Collapse' : 'Expand'} details for ${item.title}`}
                    className="flex items-start gap-2.5 text-left flex-1 min-w-[200px] cursor-pointer"
                >
                    <span className="mt-0.5 text-t3 shrink-0">
                        {open ? <ChevronUp className="w-4 h-4 text-teal-500" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-semibold text-t1 truncate">{item.title}</p>
                            <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-semibold', statusMeta.cls)}>
                                {statusMeta.label}
                            </span>
                            {(item.lineItems?.length || 0) > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500 text-[10px] font-medium">
                                    {item.lineItems.length} item{item.lineItems.length === 1 ? '' : 's'}
                                </span>
                            )}
                        </div>
                        <p className="text-[11px] text-t3 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>{item.category}</span>
                            {item.vendorName && (
                                <>
                                    <span>·</span>
                                    <span className="text-t2">{item.vendorName}</span>
                                </>
                            )}
                            {item.vendorPhone && (
                                <>
                                    <span>·</span>
                                    <span>{item.vendorPhone}</span>
                                </>
                            )}
                            {item.advanceAmount > 0 && (
                                <>
                                    <span>·</span>
                                    <span className="text-amber-500 font-medium">Token: {fmtMoney(item.advanceAmount, currency)}</span>
                                </>
                            )}
                        </p>
                    </div>
                </button>

                <div className="flex items-center gap-3 shrink-0 ml-auto">
                    <div className="text-right">
                        <p className="text-xs font-bold text-t1 tabular-nums">
                            {fmtMoney(item.actualAmount, currency)} / {fmtMoney(item.plannedAmount, currency)}
                        </p>
                        {item.balanceDue > 0 && (
                            <p className="text-[10px] text-amber-500 tabular-nums">Due: {fmtMoney(item.balanceDue, currency)}</p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Delete budget item ${item.title}`}
                        className="h-7 w-7 rounded-lg hover:bg-rose-500/15 flex items-center justify-center text-t3 hover:text-rose-500 cursor-pointer"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {/* Expanded Editable Sub-Section */}
            {open && (
                <div className="px-4 pb-4 pt-3 border-t border-line space-y-5 animate-fade-in">
                    {/* 1. Core Spending & Token / Advance Payment */}
                    <div className="space-y-2.5">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-teal-500 flex items-center gap-1.5">
                            <Wallet className="w-3.5 h-3.5" /> Spending & Token / Advance Payment
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                            <input
                                type="text"
                                aria-label="Item title"
                                placeholder="Item title"
                                value={draft.title}
                                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                className="sm:col-span-2 px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <input
                                type="text"
                                aria-label="Category"
                                placeholder="Category"
                                value={draft.category}
                                onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <select
                                aria-label="Payment status"
                                value={draft.status}
                                onChange={(e) => setDraft({ ...draft, status: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            >
                                <option value="planned">Planned</option>
                                <option value="booked">Booked</option>
                                <option value="deposit_paid">Token / Deposit Paid</option>
                                <option value="paid">Paid in Full</option>
                            </select>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <label className="space-y-1 text-[10px] text-t3">
                                Planned Amount
                                <input
                                    type="number"
                                    min="0"
                                    value={draft.plannedAmount}
                                    onChange={(e) => setDraft({ ...draft, plannedAmount: e.target.value })}
                                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1 tabular-nums"
                                />
                            </label>
                            <label className="space-y-1 text-[10px] text-t3">
                                Actual Spent
                                <input
                                    type="number"
                                    min="0"
                                    value={draft.actualAmount}
                                    onChange={(e) => setDraft({ ...draft, actualAmount: e.target.value })}
                                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1 tabular-nums"
                                />
                            </label>
                            <label className="space-y-1 text-[10px] text-t3">
                                Token / Advance Paid
                                <input
                                    type="number"
                                    min="0"
                                    value={draft.advanceAmount}
                                    onChange={(e) => setDraft({ ...draft, advanceAmount: e.target.value })}
                                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-amber-500 font-semibold tabular-nums"
                                />
                            </label>
                            <div className="space-y-1 text-[10px] text-t3">
                                <span>Balance Due (auto)</span>
                                <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-bold text-amber-500 tabular-nums">
                                    {fmtMoney(balanceDue, currency)}
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <label className="space-y-1 text-[10px] text-t3">
                                Advance Paid Date
                                <input
                                    type="date"
                                    value={draft.advancePaidDate}
                                    onChange={(e) => setDraft({ ...draft, advancePaidDate: e.target.value })}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                />
                            </label>
                            <label className="space-y-1 text-[10px] text-t3">
                                Advance Mode
                                <select
                                    value={draft.advanceMode}
                                    onChange={(e) => setDraft({ ...draft, advanceMode: e.target.value })}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                >
                                    <option value="upi">UPI</option>
                                    <option value="card">Card</option>
                                    <option value="netbanking">Bank Transfer</option>
                                    <option value="cash">Cash</option>
                                    <option value="wallet">Wallet</option>
                                    <option value="cheque">Cheque</option>
                                </select>
                            </label>
                            <label className="space-y-1 text-[10px] text-t3">
                                Payment Due Date
                                <input
                                    type="date"
                                    value={draft.dueDate}
                                    onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                />
                            </label>
                            <label className="space-y-1 text-[10px] text-t3">
                                Assigned To
                                <input
                                    type="text"
                                    placeholder="e.g., Dad / Neha"
                                    value={draft.assignedTo}
                                    onChange={(e) => setDraft({ ...draft, assignedTo: e.target.value })}
                                    className="w-full px-2.5 py-1.5 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                />
                            </label>
                        </div>
                    </div>

                    {/* 2. Vendor Details */}
                    <div className="space-y-2.5 pt-3 border-t border-line">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-blue-500 flex items-center gap-1.5">
                                <Store className="w-3.5 h-3.5" /> Vendor Contact & Notes
                            </h4>
                            <div className="flex items-center gap-2 text-[11px]">
                                {sanitizeTel(draft.vendorPhone) && (
                                    <a href={`tel:${sanitizeTel(draft.vendorPhone)}`} className="inline-flex items-center gap-1 text-emerald-500 hover:underline font-medium">
                                        <Phone className="w-3 h-3" /> Call
                                    </a>
                                )}
                                {sanitizeMailto(draft.vendorEmail) && (
                                    <a href={`mailto:${sanitizeMailto(draft.vendorEmail)}`} className="inline-flex items-center gap-1 text-blue-500 hover:underline font-medium">
                                        <Mail className="w-3 h-3" /> Email
                                    </a>
                                )}
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                                type="text"
                                placeholder="Vendor / business name"
                                value={draft.vendorName}
                                onChange={(e) => setDraft({ ...draft, vendorName: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <input
                                type="tel"
                                placeholder="Phone number (e.g., +91 98200 11223)"
                                value={draft.vendorPhone}
                                onChange={(e) => setDraft({ ...draft, vendorPhone: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <input
                                type="email"
                                placeholder="Vendor email (optional)"
                                value={draft.vendorEmail}
                                onChange={(e) => setDraft({ ...draft, vendorEmail: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <div className="relative">
                                <MapPin className="w-3.5 h-3.5 text-t3 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Vendor address / location"
                                    value={draft.vendorAddress}
                                    onChange={(e) => setDraft({ ...draft, vendorAddress: e.target.value })}
                                    className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                />
                            </div>
                        </div>
                        <textarea
                            rows={2}
                            placeholder="Vendor notes, agreement terms, token receipt ID, delivery timings..."
                            value={draft.notes}
                            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl bg-[var(--surface-solid)] border border-line text-xs text-t1 resize-none"
                        />
                    </div>

                    {/* 3. Itemized Sub-Breakdown */}
                    <div className="space-y-2.5 pt-3 border-t border-line">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-violet-500 flex items-center gap-1.5">
                                <ListChecks className="w-3.5 h-3.5" /> Itemized Price Breakdown ({fmtMoney(breakdownTotal, currency)})
                            </h4>
                            {breakdownTotal > 0 && (
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setDraft({ ...draft, plannedAmount: String(breakdownTotal) })}
                                        className="text-[11px] font-semibold text-blue-500 hover:underline cursor-pointer"
                                    >
                                        Apply to Planned
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDraft({ ...draft, actualAmount: String(breakdownTotal) })}
                                        className="text-[11px] font-semibold text-teal-500 hover:underline cursor-pointer"
                                    >
                                        Apply to Actual
                                    </button>
                                </div>
                            )}
                        </div>

                        {draft.lineItems.length > 0 && (
                            <div className="space-y-1.5">
                                {draft.lineItems.map((line) => (
                                    <div key={line.id} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                                        <input
                                            type="text"
                                            value={line.name}
                                            onChange={(e) => handleUpdateLine(line.id, 'name', e.target.value)}
                                            aria-label="Sub-item name"
                                            className="col-span-5 px-2.5 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="any"
                                            value={line.qty}
                                            onChange={(e) => handleUpdateLine(line.id, 'qty', e.target.value)}
                                            aria-label="Sub-item quantity"
                                            className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1 text-right tabular-nums"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            value={line.unitPrice}
                                            onChange={(e) => handleUpdateLine(line.id, 'unitPrice', e.target.value)}
                                            aria-label="Sub-item unit price"
                                            className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1 text-right tabular-nums"
                                        />
                                        <span className="col-span-2 text-right font-semibold text-t1 tabular-nums truncate">
                                            {fmtMoney((Number(line.qty) || 1) * (Number(line.unitPrice) || 0), currency)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveLine(line.id)}
                                            aria-label={`Remove sub-item ${line.name}`}
                                            className="col-span-1 flex justify-center text-t3 hover:text-rose-500 cursor-pointer"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="grid grid-cols-12 gap-1.5 items-center pt-1">
                            <input
                                type="text"
                                placeholder="Add sub-item (e.g., Stage Flowers)"
                                value={newLine.name}
                                onChange={(e) => setNewLine({ ...newLine, name: e.target.value })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddLine();
                                    }
                                }}
                                aria-label="New sub-item name"
                                className="col-span-5 px-2.5 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1"
                            />
                            <input
                                type="number"
                                min="0.01"
                                step="any"
                                placeholder="Qty"
                                value={newLine.qty}
                                onChange={(e) => setNewLine({ ...newLine, qty: e.target.value })}
                                aria-label="New sub-item quantity"
                                className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1 text-right"
                            />
                            <input
                                type="number"
                                min="0"
                                placeholder="Price"
                                value={newLine.unitPrice}
                                onChange={(e) => setNewLine({ ...newLine, unitPrice: e.target.value })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddLine();
                                    }
                                }}
                                aria-label="New sub-item unit price"
                                className="col-span-2 px-2 py-1.5 rounded-lg bg-[var(--surface-solid)] border border-line text-xs text-t1 text-right"
                            />
                            <span className="col-span-2 text-right text-xs font-medium text-t3 tabular-nums truncate">
                                {fmtMoney((Number(newLine.qty) || 1) * (Number(newLine.unitPrice) || 0), currency)}
                            </span>
                            <button
                                type="button"
                                onClick={handleAddLine}
                                aria-label="Add breakdown item"
                                className="col-span-1 h-8 rounded-lg bg-teal-500/15 hover:bg-teal-500/25 text-accent text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                            >
                                <Plus className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>

                    <div className="pt-3 border-t border-line flex items-center justify-end gap-2">
                        <Button pill size="sm" onClick={handleSave} isLoading={saving}>
                            <Save className="w-3.5 h-3.5" />
                            Save Item Details
                        </Button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BudgetItemCard;
