import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Upload, Trash2, Plus, DatabaseZap, FileSpreadsheet, Database, FlaskConical } from 'lucide-react';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Toggle from '../components/ui/Toggle';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import SegmentedControl from '../components/ui/SegmentedControl';
import CategoryBadge from '../components/CategoryBadge';
import { ExcelImportModal } from '../components/ExcelImportModal';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { exportExpensesToXlsx } from '../utils/excel';
import { COLOR_OPTIONS, CURRENCIES, ICON_OPTIONS, PAYMENT_MODES } from '../utils/constants';
import { getTodayKey } from '../utils/format';

const COLOR_RATIONALE = [
    { name: 'Midnight Slate / Porcelain', hex: '#090E1A / #F3F6FA', role: 'Canvas', why: 'Cooler institutional slate/porcelain conveys financial stability and reduces eye fatigue vs harsh black or pure white.' },
    { name: 'Emerald Teal', hex: '#0D9488 → #14B8A6', role: 'Primary Brand', why: 'Signals calm growth, clarity, and Spendee/Wise-style approachability while avoiding generic purple-blue palettes.' },
    { name: 'Royal Cobalt', hex: '#2563EB → #3B82F6', role: 'Secondary / Plan', why: 'Enterprise trust and analytical focus for Essentials, budgets, and cashflow charts.' },
    { name: 'Emerald Green', hex: '#10B981', role: 'Positive', why: 'Immediately communicates income, savings milestones, and under-budget cushion.' },
    { name: 'Warm Amber', hex: '#F59E0B', role: 'Caution', why: 'Gentle heads-up at 75–99% cap utilization and upcoming due dates.' },
    { name: 'Coral Rose', hex: '#F43F5E', role: 'Alert', why: 'Clear over-budget and destructive signal without aggressive alarm red.' },
];

const Settings = () => {
    const {
        categories,
        groupedSelectOptions,
        recurringItems,
        settings,
        dataMode,
        isDemoMode,
        switchDataMode,
        updateSettings,
        toggleTheme,
        refreshCategories,
        refreshRecurring,
        reloadAll,
        formatCurrency,
        notify,
        dataVersion,
    } = useApp();

    const [searchParams] = useSearchParams();
    const initialTab = searchParams.get('tab');
    const validTabs = ['general', 'appearance', 'categories', 'recurring', 'data'];
    const [activeTab, setActiveTab] = useState(validTabs.includes(initialTab) ? initialTab : 'general');
    const [appliedTabParam, setAppliedTabParam] = useState(initialTab);
    if (initialTab !== appliedTabParam) {
        setAppliedTabParam(initialTab);
        if (validTabs.includes(initialTab)) setActiveTab(initialTab);
    }
    const fileInputRef = useRef(null);
    const [stats, setStats] = useState(null);
    const [showExcelModal, setShowExcelModal] = useState(false);
    const [exportFrom, setExportFrom] = useState('');
    const [exportTo, setExportTo] = useState('');
    const [exportingXlsx, setExportingXlsx] = useState(false);

    const [prefDraft, setPrefDraft] = useState(null);
    const prefForm = prefDraft ?? {
        currency: settings.currency,
        defaultMonthlyIncome: settings.defaultMonthlyIncome ? String(settings.defaultMonthlyIncome) : '',
        targetSavingsRate: String(settings.targetSavingsRate ?? 20),
    };
    const updatePref = (patch) => setPrefDraft({ ...prefForm, ...patch });

    const [newCat, setNewCat] = useState({
        label: '',
        group: 'lifestyle',
        color: COLOR_OPTIONS[4],
        icon: 'Sparkles',
    });

    const [newRec, setNewRec] = useState({
        title: '',
        amount: '',
        category: 'utilities',
        dayOfMonth: '1',
        paymentMode: 'upi',
    });

    useEffect(() => {
        api.backup.stats().then((r) => setStats(r.data)).catch(() => {});
    }, [dataVersion]);

    const handleSavePrefs = async (e) => {
        e.preventDefault();
        try {
            await updateSettings({
                currency: prefForm.currency,
                defaultMonthlyIncome: parseFloat(prefForm.defaultMonthlyIncome) || 0,
                targetSavingsRate: parseFloat(prefForm.targetSavingsRate) || 20,
            });
            setPrefDraft(null);
        } catch (err) {
            notify(err.message || 'Failed to save', 'error');
        }
    };

    const handleAddCategory = async (e) => {
        e.preventDefault();
        if (!newCat.label.trim()) return;
        try {
            await api.categories.create(newCat);
            setNewCat({ label: '', group: 'lifestyle', color: COLOR_OPTIONS[4], icon: 'Sparkles' });
            await refreshCategories();
            notify('Category created!');
        } catch (err) {
            notify(err.message || 'Failed to add category', 'error');
        }
    };

    const handleDeleteCategory = async (cat) => {
        if (!window.confirm(`Delete "${cat.label}"? Linked records move to Others.`)) return;
        try {
            await api.categories.remove(cat.id);
            await refreshCategories();
            notify('Category removed', 'info');
        } catch (err) {
            notify(err.message || 'Failed to remove', 'error');
        }
    };

    const handleAddRecurring = async (e) => {
        e.preventDefault();
        if (!newRec.title.trim() || !parseFloat(newRec.amount)) return;
        try {
            await api.recurring.create({
                title: newRec.title.trim(),
                amount: parseFloat(newRec.amount),
                category: newRec.category,
                dayOfMonth: Number(newRec.dayOfMonth) || 1,
                paymentMode: newRec.paymentMode,
            });
            setNewRec({ title: '', amount: '', category: newRec.category, dayOfMonth: '1', paymentMode: 'upi' });
            await refreshRecurring();
            notify('Recurring bill saved');
        } catch (err) {
            notify(err.message || 'Failed to save', 'error');
        }
    };

    const handleDeleteRecurring = async (item) => {
        if (!window.confirm(`Remove "${item.title}"?`)) return;
        try {
            await api.recurring.remove(item.id);
            await refreshRecurring();
            notify('Removed', 'info');
        } catch (err) {
            notify(err.message || 'Failed to delete', 'error');
        }
    };

    const handleSeedDemo = async () => {
        if (!window.confirm('Switch to Test Data sandbox and refresh its sample month? Your Live Data stays untouched.')) return;
        try {
            await switchDataMode('demo');
            await api.backup.seedDemo();
            await reloadAll();
            notify('Test Data sandbox refreshed!');
        } catch (err) {
            notify(err.message || 'Failed to seed demo', 'error');
        }
    };

    const handleExportExcel = async () => {
        try {
            setExportingXlsx(true);
            const res = await api.expenses.exportRows({ from: exportFrom, to: exportTo });
            const rows = res.data || [];
            if (rows.length === 0) {
                notify('No matching expenses to export.', 'info');
                return;
            }
            const tag = exportFrom && exportTo ? `${exportFrom}_to_${exportTo}` : getTodayKey();
            await exportExpensesToXlsx({
                expenses: rows,
                filename: `spendwise_${dataMode}_${tag}.xlsx`,
                includeSummaries: true,
            });
            notify(`Exported ${rows.length} row${rows.length === 1 ? '' : 's'} to Excel (.xlsx)!`);
        } catch (err) {
            notify(err.message || 'Excel export failed', 'error');
        } finally {
            setExportingXlsx(false);
        }
    };

    const handleExportJson = async () => {
        try {
            const res = await api.backup.exportAll();
            const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `spendwise_backup_${getTodayKey()}.json`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            notify('Backup downloaded');
        } catch (err) {
            notify(err.message || 'Export failed', 'error');
        }
    };

    const handleImportJson = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        e.target.value = '';
        try {
            const parsed = JSON.parse(await file.text());
            const res = await api.backup.importAll(parsed);
            await reloadAll();
            notify(`Restored ${res.data.importedExpenses} transactions`);
        } catch (err) {
            notify(err.message || 'Invalid backup file', 'error');
        }
    };

    const handleReset = async () => {
        if (!window.confirm('Delete ALL expenses, budgets, and custom categories?')) return;
        if (!window.confirm('Cannot be undone without a backup. Proceed?')) return;
        try {
            await api.backup.resetAll();
            await reloadAll();
            notify('Database reset', 'info');
        } catch (err) {
            notify(err.message || 'Reset failed', 'error');
        }
    };

    const customCategories = categories.filter((c) => !c.isSystem);
    const tabLabels = {
        general: 'General',
        appearance: 'Appearance',
        categories: 'Categories',
        recurring: 'Recurring',
        data: 'Data & Backup',
    };

    return (
        <div className="max-w-4xl space-y-6 animate-fade-up">
            <Breadcrumbs
                items={[
                    { label: 'Overview', to: '/' },
                    { label: 'Settings', to: '/settings' },
                    { label: tabLabels[activeTab] },
                ]}
            />

            <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Settings</h1>

            <div className="scroll-strip pb-1">
                <SegmentedControl
                    value={activeTab}
                    onChange={setActiveTab}
                    options={[
                        { value: 'general', label: 'General' },
                        { value: 'appearance', label: 'Appearance' },
                        { value: 'categories', label: 'Categories' },
                        { value: 'recurring', label: 'Recurring' },
                        { value: 'data', label: 'Data' },
                    ]}
                />
            </div>

            {activeTab === 'general' && (
                <Card className="p-6">
                    <form onSubmit={handleSavePrefs} className="space-y-4 max-w-md">
                        <Select
                            label="Currency"
                            value={prefForm.currency}
                            onChange={(e) => updatePref({ currency: e.target.value })}
                            options={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                        />
                        <Input
                            label="Default Monthly Income"
                            type="number"
                            min="0"
                            placeholder="e.g. 120000"
                            value={prefForm.defaultMonthlyIncome}
                            onChange={(e) => updatePref({ defaultMonthlyIncome: e.target.value })}
                            hint="Pre-fills new months in Budgets."
                        />
                        <Input
                            label="Target Savings Rate (%)"
                            type="number"
                            min="0"
                            max="90"
                            value={prefForm.targetSavingsRate}
                            onChange={(e) => updatePref({ targetSavingsRate: e.target.value })}
                        />
                        <Button type="submit" pill>Save Preferences</Button>
                    </form>
                </Card>
            )}

            {activeTab === 'appearance' && (
                <div className="space-y-5">
                    <Card className="p-6">
                        <Toggle
                            checked={settings.theme === 'light'}
                            onChange={toggleTheme}
                            label="Porcelain Light Mode"
                            description="Switch seamlessly between Midnight Slate (Dark) and Porcelain Ice (Light). Synced everywhere."
                        />
                    </Card>

                    <Card className="overflow-hidden">
                        <div className="px-5 py-4 border-b border-line">
                            <h2 className="text-sm font-bold font-display text-t1">Enterprise Palette Rationale</h2>
                            <p className="text-xs text-t3 mt-0.5">
                                Every color in SpendWise serves a specific psychological and functional purpose.
                            </p>
                        </div>
                        <div className="divide-y divide-[var(--border-subtle)]">
                            {COLOR_RATIONALE.map((c) => (
                                <div key={c.name} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-t1">
                                            {c.name}{' '}
                                            <span className="text-[11px] font-mono text-t3 ml-1">{c.hex}</span>
                                        </p>
                                        <p className="text-xs text-t2 mt-0.5">{c.why}</p>
                                    </div>
                                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-field border border-line text-t2 shrink-0 w-fit">
                                        {c.role}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>
            )}

            {activeTab === 'categories' && (
                <Card className="p-6 space-y-6">
                    <form onSubmit={handleAddCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-4">
                            <Input
                                label="New Category"
                                placeholder="e.g. Pet Care"
                                value={newCat.label}
                                onChange={(e) => setNewCat((p) => ({ ...p, label: e.target.value }))}
                                required
                            />
                        </div>
                        <div className="sm:col-span-3">
                            <Select
                                label="Group"
                                value={newCat.group}
                                onChange={(e) => setNewCat((p) => ({ ...p, group: e.target.value }))}
                                options={[
                                    { value: 'essentials', label: 'Essentials' },
                                    { value: 'lifestyle', label: 'Lifestyle' },
                                    { value: 'financial', label: 'Debt & Fees' },
                                    { value: 'savings', label: 'Savings' },
                                    { value: 'other', label: 'Other' },
                                ]}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Select
                                label="Icon"
                                value={newCat.icon}
                                onChange={(e) => setNewCat((p) => ({ ...p, icon: e.target.value }))}
                                options={ICON_OPTIONS.map((ic) => ({ value: ic, label: ic }))}
                            />
                        </div>
                        <div className="sm:col-span-1">
                            <label className="block text-xs font-medium text-t2 mb-1.5">Color</label>
                            <input
                                type="color"
                                value={newCat.color}
                                onChange={(e) => setNewCat((p) => ({ ...p, color: e.target.value }))}
                                className="h-10 w-full rounded-xl bg-field border border-line p-1 cursor-pointer"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Button type="submit" pill className="w-full">
                                <Plus className="w-3.5 h-3.5" />
                                Add
                            </Button>
                        </div>
                    </form>

                    <div className="pt-4 border-t border-line">
                        <p className="text-xs font-semibold text-t2 mb-3">All Categories ({categories.length})</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {categories.map((cat) => (
                                <div key={cat.id} className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-field border border-line">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <CategoryBadge icon={cat.icon} color={cat.color} size="xs" />
                                        <span className="text-xs font-medium text-t1 truncate">{cat.label}</span>
                                    </div>
                                    {!cat.isSystem && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteCategory(cat)}
                                            className="p-1 text-t3 hover:text-rose-500 cursor-pointer"
                                            aria-label="Delete"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                        {customCategories.length === 0 && (
                            <p className="text-[11px] text-t3 mt-3">Tip: Add custom categories above for your exact lifestyle.</p>
                        )}
                    </div>
                </Card>
            )}

            {activeTab === 'recurring' && (
                <Card className="p-6 space-y-6">
                    <form onSubmit={handleAddRecurring} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                        <div className="sm:col-span-3">
                            <Input
                                label="Bill / SIP Name"
                                placeholder="Rent, Fiber, SIP"
                                value={newRec.title}
                                onChange={(e) => setNewRec((p) => ({ ...p, title: e.target.value }))}
                                required
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Input
                                label="Amount"
                                type="number"
                                min="1"
                                value={newRec.amount}
                                onChange={(e) => setNewRec((p) => ({ ...p, amount: e.target.value }))}
                                required
                            />
                        </div>
                        <div className="sm:col-span-3">
                            <Select
                                label="Category"
                                value={newRec.category}
                                onChange={(e) => setNewRec((p) => ({ ...p, category: e.target.value }))}
                                groups={groupedSelectOptions}
                            />
                        </div>
                        <div className="sm:col-span-1">
                            <Input
                                label="Day"
                                type="number"
                                min="1"
                                max="31"
                                value={newRec.dayOfMonth}
                                onChange={(e) => setNewRec((p) => ({ ...p, dayOfMonth: e.target.value }))}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <Select
                                label="Wallet"
                                value={newRec.paymentMode}
                                onChange={(e) => setNewRec((p) => ({ ...p, paymentMode: e.target.value }))}
                                options={PAYMENT_MODES.map((m) => ({ value: m.id, label: m.label }))}
                            />
                        </div>
                        <div className="sm:col-span-1">
                            <Button type="submit" size="icon" className="w-full h-10" aria-label="Add recurring">
                                <Plus className="w-4 h-4" />
                            </Button>
                        </div>
                    </form>

                    <div className="pt-4 border-t border-line divide-y divide-[var(--border-subtle)]">
                        {recurringItems.length === 0 ? (
                            <p className="text-xs text-t3 py-4 text-center">No recurring bills configured yet.</p>
                        ) : (
                            recurringItems.map((item) => (
                                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <CategoryBadge icon={item.categoryIcon} color={item.categoryColor} size="sm" />
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-t1 truncate">{item.title}</p>
                                            <p className="text-xs text-t3">
                                                {item.categoryLabel} · Day {item.dayOfMonth}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="text-sm font-bold text-t1 tabular-nums">{formatCurrency(item.amount)}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteRecurring(item)}
                                            className="p-1.5 text-t3 hover:text-rose-500 cursor-pointer"
                                            aria-label="Delete"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </Card>
            )}

            {activeTab === 'data' && (
                <Card className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                    {stats && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-[var(--border-subtle)] px-5 py-5 text-center">
                            <div>
                                <p className="text-xl font-bold text-t1 tabular-nums">{stats.expenses}</p>
                                <p className="text-xs text-t3">Transactions</p>
                            </div>
                            <div>
                                <p className="text-xl font-bold text-t1 tabular-nums">{stats.monthlyPlans}</p>
                                <p className="text-xs text-t3">Monthly Plans</p>
                            </div>
                            <div>
                                <p className="text-xl font-bold text-t1 tabular-nums">{stats.futureExpenses ?? 0}</p>
                                <p className="text-xs text-t3">Future Plans</p>
                            </div>
                            <div>
                                <p className="text-xl font-bold text-t1 tabular-nums">{stats.recurringItems}</p>
                                <p className="text-xs text-t3">Recurring</p>
                            </div>
                        </div>
                    )}

                    <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <p className="text-sm font-semibold text-t1">Active Workspace Mode</p>
                            <p className="text-xs text-t3">
                                Live Data starts clean for real tracking. Test Data is a completely isolated sandbox.
                            </p>
                        </div>
                        <SegmentedControl
                            size="sm"
                            value={dataMode}
                            onChange={switchDataMode}
                            options={[
                                { value: 'live', label: 'Live Data', icon: Database },
                                { value: 'demo', label: 'Test Data', icon: FlaskConical },
                            ]}
                        />
                    </div>

                    <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <p className="text-sm font-semibold text-t1">Import from Excel / CSV</p>
                            <p className="text-xs text-t3">Smart column mapping, custom rules, duplicate detection & Day/Week/Month/Year conversion.</p>
                        </div>
                        <Button pill size="sm" variant="secondary" onClick={() => setShowExcelModal(true)}>
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                            Import Excel
                        </Button>
                    </div>

                    <div className="px-5 py-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-semibold text-t1">Export Multi-Sheet Excel (.xlsx)</p>
                                <p className="text-xs text-t3">Includes Transactions plus Category, Day, Week, Month & Year summary sheets.</p>
                            </div>
                            <Button pill size="sm" variant="outline" onClick={handleExportExcel} isLoading={exportingXlsx}>
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                                Export Excel
                            </Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-md">
                            <Input label="From (optional)" type="date" value={exportFrom} onChange={(e) => setExportFrom(e.target.value)} />
                            <Input label="To (optional)" type="date" value={exportTo} onChange={(e) => setExportTo(e.target.value)} />
                        </div>
                    </div>

                    {isDemoMode && (
                        <div className="px-5 py-4 flex items-center justify-between gap-4">
                            <div>
                                <p className="text-sm font-semibold text-t1">Refresh Test Data</p>
                                <p className="text-xs text-t3">Reset the isolated Test Data sandbox back to its curated sample dataset.</p>
                            </div>
                            <Button pill size="sm" variant="secondary" onClick={handleSeedDemo}>
                                <DatabaseZap className="w-3.5 h-3.5" />
                                Refresh Demo
                            </Button>
                        </div>
                    )}

                    <div className="px-5 py-4 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold text-t1">Export Backup (JSON)</p>
                            <p className="text-xs text-t3">Full snapshot of expenses, plans, future plans, recurring & categories.</p>
                        </div>
                        <Button pill size="sm" variant="outline" onClick={handleExportJson}>
                            <Download className="w-3.5 h-3.5" />
                            JSON
                        </Button>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold text-t1">Export CSV</p>
                            <p className="text-xs text-t3">Ready for Google Sheets or legacy tools.</p>
                        </div>
                        <a href={api.expenses.exportCsvUrl()} download>
                            <Button pill size="sm" variant="outline">
                                <Download className="w-3.5 h-3.5" />
                                CSV
                            </Button>
                        </a>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold text-t1">Restore Backup</p>
                            <p className="text-xs text-t3">Supports v2 full JSON & legacy v1 arrays.</p>
                        </div>
                        <div>
                            <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportJson} />
                            <Button pill size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                                <Upload className="w-3.5 h-3.5" />
                                Import
                            </Button>
                        </div>
                    </div>

                    <div className="px-5 py-4 flex items-center justify-between gap-4">
                        <div>
                            <p className="text-sm font-semibold text-rose-500">Reset {isDemoMode ? 'Test Data' : 'Live Database'}</p>
                            <p className="text-xs text-t3">Removes saved records only in the currently active workspace.</p>
                        </div>
                        <Button pill size="sm" variant="danger" onClick={handleReset}>
                            Reset
                        </Button>
                    </div>
                </Card>
            )}

            <ExcelImportModal open={showExcelModal} onClose={() => setShowExcelModal(false)} />
        </div>
    );
};

export default Settings;
