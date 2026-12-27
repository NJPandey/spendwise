import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Search,
    SlidersHorizontal,
    Download,
    Plus,
    ChevronLeft,
    ChevronRight,
    Trash2,
    List,
    CalendarDays,
    FileSpreadsheet,
    Upload,
    X,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import SegmentedControl from '../components/ui/SegmentedControl';
import CategoryBadge from '../components/CategoryBadge';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { exportExpensesToXlsx } from '../utils/excel';
import { PAYMENT_MODES } from '../utils/constants';
import { formatDate, getTodayKey } from '../utils/format';

function getDayHeading(dateKey) {
    const today = getTodayKey();
    if (dateKey === today) return 'Today';
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (dateKey === yesterday) return 'Yesterday';
    return formatDate(dateKey, 'EEE, dd MMM yyyy');
}

const ExpensesList = () => {
    const { groupedSelectOptions, categoryMap, formatCurrency, bumpData, dataVersion, notify, openExpenseDrawer } = useApp();
    const [searchParams] = useSearchParams();
    const paramsKey = searchParams.toString();

    const [viewMode, setViewMode] = useState('timeline'); // timeline | table
    const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
    const [debouncedSearch, setDebouncedSearch] = useState(searchTerm);
    const [filterMonth, setFilterMonth] = useState(searchParams.get('month') || '');
    const [filterFrom, setFilterFrom] = useState(searchParams.get('from') || '');
    const [filterTo, setFilterTo] = useState(searchParams.get('to') || '');
    const [filterCategory, setFilterCategory] = useState(searchParams.get('category') || '');
    const [filterGroup, setFilterGroup] = useState(searchParams.get('group') || '');
    const [filterPayment, setFilterPayment] = useState(searchParams.get('paymentMode') || '');
    const [sortOption, setSortOption] = useState('date:desc');
    const [page, setPage] = useState(1);
    const [showFilters, setShowFilters] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [exportingXlsx, setExportingXlsx] = useState(false);

    // Keep filters synced when navigating via Notification/Wallet/Category links while already mounted
    const [appliedParamsKey, setAppliedParamsKey] = useState(paramsKey);
    if (paramsKey !== appliedParamsKey) {
        setAppliedParamsKey(paramsKey);
        const sp = new URLSearchParams(paramsKey);
        const nextSearch = sp.get('search') || '';
        setSearchTerm(nextSearch);
        setDebouncedSearch(nextSearch);
        setFilterMonth(sp.get('month') || '');
        setFilterFrom(sp.get('from') || '');
        setFilterTo(sp.get('to') || '');
        setFilterCategory(sp.get('category') || '');
        setFilterGroup(sp.get('group') || '');
        setFilterPayment(sp.get('paymentMode') || '');
        setPage(1);
    }

    const [items, setItems] = useState([]);
    const [meta, setMeta] = useState({ total: 0, totalAmount: 0, totalPages: 1, page: 1 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchTerm.trim());
            setPage(1);
        }, 250);
        return () => clearTimeout(timer);
    }, [searchTerm]);

    const loadExpenses = useCallback(async () => {
        try {
            setLoading(true);
            const [sortBy, sortDir] = sortOption.split(':');
            const res = await api.expenses.list({
                search: debouncedSearch,
                month: filterMonth,
                from: filterFrom,
                to: filterTo,
                category: filterCategory,
                group: filterGroup,
                paymentMode: filterPayment,
                sortBy,
                sortDir,
                page,
                limit: viewMode === 'timeline' ? 50 : 25,
            });
            setItems(res.data);
            setMeta(res.meta);
        } catch (err) {
            notify(err.message || 'Failed to load timeline', 'error');
        } finally {
            setLoading(false);
        }
    }, [debouncedSearch, filterMonth, filterFrom, filterTo, filterCategory, filterGroup, filterPayment, sortOption, page, viewMode, notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadExpenses();
        });
        return () => {
            cancelled = true;
        };
    }, [loadExpenses, dataVersion]);

    const groupedByDay = useMemo(() => {
        const groups = [];
        const map = new Map();
        for (const tx of items) {
            let entry = map.get(tx.date);
            if (!entry) {
                entry = { date: tx.date, heading: getDayHeading(tx.date), subtotal: 0, items: [] };
                map.set(tx.date, entry);
                groups.push(entry);
            }
            entry.items.push(tx);
            entry.subtotal += tx.amount;
        }
        return groups;
    }, [items]);

    const handleDelete = async (e, tx) => {
        e.stopPropagation();
        if (!window.confirm(`Delete "${tx.title}" (${formatCurrency(tx.amount)})?`)) return;
        try {
            await api.expenses.remove(tx.id);
            bumpData();
            notify('Deleted', 'info');
        } catch (err) {
            notify(err.message || 'Failed to delete', 'error');
        }
    };

    const activeFilterCount = [filterMonth, filterFrom, filterTo, filterCategory, filterGroup, filterPayment].filter(Boolean).length;
    const clearFilters = () => {
        setFilterMonth('');
        setFilterFrom('');
        setFilterTo('');
        setFilterCategory('');
        setFilterGroup('');
        setFilterPayment('');
        setSearchTerm('');
        setPage(1);
    };

    const filterPayload = {
        search: debouncedSearch,
        month: filterMonth,
        from: filterFrom,
        to: filterTo,
        category: filterCategory,
        group: filterGroup,
        paymentMode: filterPayment,
    };

    const handleExportCsv = () => {
        const url = api.expenses.exportCsvUrl(filterPayload);
        const a = document.createElement('a');
        a.href = url;
        a.download = `spendwise_expenses_${getTodayKey()}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (url.startsWith('blob:')) {
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
    };

    const handleExportXlsx = async () => {
        try {
            setExportingXlsx(true);
            const res = await api.expenses.exportRows(filterPayload);
            const rows = res.data || [];
            if (rows.length === 0) {
                notify('No matching transactions to export.', 'info');
                return;
            }
            const tag = filterMonth || (filterFrom && filterTo ? `${filterFrom}_to_${filterTo}` : getTodayKey());
            await exportExpensesToXlsx({
                expenses: rows,
                filename: `spendwise_expenses_${tag}.xlsx`,
                includeSummaries: true,
            });
            notify(`Exported ${rows.length} row${rows.length === 1 ? '' : 's'} to Excel (.xlsx)!`);
        } catch (err) {
            notify(err.message || 'Excel export failed', 'error');
        } finally {
            setExportingXlsx(false);
        }
    };

    const breadcrumbItems = [
        { label: 'Overview', to: '/' },
        { label: 'Timeline', to: '/expenses', onClick: clearFilters },
    ];
    if (filterCategory) {
        breadcrumbItems.push({ label: categoryMap.get(filterCategory)?.label || filterCategory });
    } else if (filterPayment) {
        breadcrumbItems.push({ label: filterPayment.toUpperCase() });
    }

    return (
        <div className="space-y-5 animate-fade-up">
            <Breadcrumbs items={breadcrumbItems} />

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Timeline</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5 tabular-nums">
                        {meta.total} transaction{meta.total === 1 ? '' : 's'} · Total{' '}
                        <strong className="text-t1">{formatCurrency(meta.totalAmount)}</strong>
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <SegmentedControl
                        size="sm"
                        value={viewMode}
                        onChange={setViewMode}
                        options={[
                            { value: 'timeline', label: 'Timeline', icon: CalendarDays },
                            { value: 'table', label: 'Table', icon: List },
                        ]}
                    />
                    <Button pill variant="outline" size="sm" onClick={() => setShowImportModal(true)}>
                        <Upload className="w-3.5 h-3.5" />
                        Import Excel
                    </Button>
                    <Button pill variant="outline" size="sm" onClick={handleExportXlsx} isLoading={exportingXlsx}>
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                        Export Excel
                    </Button>
                    <Button pill variant="outline" size="sm" onClick={handleExportCsv}>
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                    </Button>
                    <Button pill size="sm" onClick={() => openExpenseDrawer(null)}>
                        <Plus className="w-3.5 h-3.5" />
                        Add
                    </Button>
                </div>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-t3" />
                    <Input
                        className="pl-10 pr-9 rounded-full"
                        placeholder="Search expenses, notes..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                    {searchTerm && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearchTerm('');
                                setDebouncedSearch('');
                                setPage(1);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-hover flex items-center justify-center text-t3 hover:text-t1 cursor-pointer"
                            aria-label="Clear search"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
                <div className="flex gap-2">
                    <div className="w-36 shrink-0">
                        <Select
                            className="rounded-full"
                            value={sortOption}
                            onChange={(e) => {
                                setSortOption(e.target.value);
                                setPage(1);
                            }}
                            options={[
                                { value: 'date:desc', label: 'Newest' },
                                { value: 'date:asc', label: 'Oldest' },
                                { value: 'amount:desc', label: 'Highest' },
                                { value: 'amount:asc', label: 'Lowest' },
                            ]}
                        />
                    </div>
                    <Button pill variant="outline" onClick={() => setShowFilters((v) => !v)}>
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        Filter
                        {activeFilterCount > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-teal-500/20 text-teal-500 font-bold">
                                {activeFilterCount}
                            </span>
                        )}
                    </Button>
                </div>
            </div>

            {showFilters && (
                <Card className="p-4 animate-fade-in">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <Input
                            label="Month"
                            type="month"
                            value={filterMonth}
                            onChange={(e) => {
                                setFilterMonth(e.target.value);
                                setPage(1);
                            }}
                        />
                        <Input
                            label="From Date"
                            type="date"
                            value={filterFrom}
                            onChange={(e) => {
                                setFilterFrom(e.target.value);
                                setPage(1);
                            }}
                        />
                        <Input
                            label="To Date"
                            type="date"
                            value={filterTo}
                            onChange={(e) => {
                                setFilterTo(e.target.value);
                                setPage(1);
                            }}
                        />
                        <Select
                            label="Group"
                            value={filterGroup}
                            onChange={(e) => {
                                setFilterGroup(e.target.value);
                                setPage(1);
                            }}
                            options={[
                                { value: '', label: 'All groups' },
                                { value: 'essentials', label: 'Essentials' },
                                { value: 'lifestyle', label: 'Lifestyle' },
                                { value: 'financial', label: 'Debt & Fees' },
                                { value: 'savings', label: 'Savings' },
                                { value: 'other', label: 'Other' },
                            ]}
                        />
                        <Select
                            label="Category"
                            value={filterCategory}
                            onChange={(e) => {
                                setFilterCategory(e.target.value);
                                setPage(1);
                            }}
                            groups={[
                                { label: 'Any', options: [{ value: '', label: 'All categories' }] },
                                ...groupedSelectOptions,
                            ]}
                        />
                        <Select
                            label="Wallet"
                            value={filterPayment}
                            onChange={(e) => {
                                setFilterPayment(e.target.value);
                                setPage(1);
                            }}
                            options={[
                                { value: '', label: 'All wallets' },
                                ...PAYMENT_MODES.map((m) => ({ value: m.id, label: m.label })),
                            ]}
                        />
                    </div>
                    {activeFilterCount > 0 && (
                        <div className="mt-3 flex justify-end">
                            <button type="button" onClick={clearFilters} className="text-xs font-medium text-teal-500 hover:underline cursor-pointer">
                                Clear filters
                            </button>
                        </div>
                    )}
                </Card>
            )}

            {/* Content */}
            {loading ? (
                <div className="py-16 text-center text-xs text-t3">Loading timeline...</div>
            ) : items.length === 0 ? (
                <Card className="py-16 px-6 text-center space-y-2">
                    <p className="text-sm font-semibold text-t1">No transactions found</p>
                    <p className="text-xs text-t3">Add an expense or adjust your filters.</p>
                </Card>
            ) : viewMode === 'timeline' ? (
                /* Spendee Signature Day-Grouped Timeline */
                <div className="space-y-4">
                    {groupedByDay.map((day) => (
                        <div key={day.date} className="space-y-2">
                            <div className="flex items-center justify-between px-2">
                                <span className="text-xs font-bold uppercase tracking-wider text-t3">
                                    {day.heading}
                                </span>
                                <span className="text-xs font-semibold text-t2 tabular-nums">
                                    {formatCurrency(day.subtotal)}
                                </span>
                            </div>
                            <Card className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                                {day.items.map((tx) => (
                                    <div
                                        key={tx.id}
                                        onClick={() => openExpenseDrawer(tx)}
                                        className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-hover transition-colors cursor-pointer group"
                                    >
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <CategoryBadge icon={tx.categoryIcon} color={tx.categoryColor} size="md" />
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-t1 truncate">{tx.title}</p>
                                                <p className="text-xs text-t3 truncate">
                                                    {tx.categoryLabel} · <span className="uppercase">{tx.paymentMode}</span>
                                                    {tx.isFixed ? ' · Fixed' : ''}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                            <span className="text-sm sm:text-base font-bold text-t1 tabular-nums">
                                                {formatCurrency(tx.amount)}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={(e) => handleDelete(e, tx)}
                                                className="flex sm:opacity-60 sm:group-hover:opacity-100 p-1.5 rounded-lg text-t3 hover:text-rose-500 hover:bg-rose-500/10 transition-all cursor-pointer"
                                                aria-label="Delete"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </Card>
                        </div>
                    ))}
                </div>
            ) : (
                /* Clean Enterprise Table View */
                <Card className="overflow-hidden">
                    <div className="hidden md:grid grid-cols-12 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-t3 border-b border-line bg-field/60">
                        <div className="col-span-2">Date</div>
                        <div className="col-span-4">Description</div>
                        <div className="col-span-3">Category</div>
                        <div className="col-span-1">Wallet</div>
                        <div className="col-span-2 text-right">Amount</div>
                    </div>
                    <div className="divide-y divide-[var(--border-subtle)]">
                        {items.map((tx) => (
                            <div
                                key={tx.id}
                                onClick={() => openExpenseDrawer(tx)}
                                className="px-5 py-3 hover:bg-hover transition-colors cursor-pointer group grid grid-cols-12 items-center gap-2"
                            >
                                <div className="col-span-3 md:col-span-2 text-xs text-t2 tabular-nums">
                                    {formatDate(tx.date, 'dd MMM')}
                                </div>
                                <div className="col-span-6 md:col-span-4 text-sm font-semibold text-t1 truncate">
                                    {tx.title}
                                </div>
                                <div className="hidden md:flex col-span-3 items-center gap-2 min-w-0">
                                    <CategoryBadge icon={tx.categoryIcon} color={tx.categoryColor} size="xs" />
                                    <span className="text-xs text-t2 truncate">{tx.categoryLabel}</span>
                                </div>
                                <div className="hidden md:block col-span-1 text-[11px] uppercase font-medium text-t3">
                                    {tx.paymentMode}
                                </div>
                                <div className="col-span-3 md:col-span-2 flex items-center justify-end gap-2">
                                    <span className="text-sm font-bold text-t1 tabular-nums">
                                        {formatCurrency(tx.amount)}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={(e) => handleDelete(e, tx)}
                                        className="flex sm:opacity-60 sm:group-hover:opacity-100 p-1 rounded text-t3 hover:text-rose-500 cursor-pointer"
                                        aria-label="Delete"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {meta.totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <Button pill variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                        <ChevronLeft className="w-4 h-4" />
                        Prev
                    </Button>
                    <span className="text-xs text-t3 tabular-nums">
                        Page {page} of {meta.totalPages}
                    </span>
                    <Button pill variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                        Next
                        <ChevronRight className="w-4 h-4" />
                    </Button>
                </div>
            )}

            <ExcelImportModal open={showImportModal} onClose={() => setShowImportModal(false)} />
        </div>
    );
};

export default ExpensesList;
