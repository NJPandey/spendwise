import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    Upload,
    FileSpreadsheet,
    ArrowRight,
    ArrowLeft,
    CheckCircle2,
    AlertTriangle,
    Plus,
    Trash2,
    Sparkles,
} from 'lucide-react';
import Button from './ui/Button';
import Input from './ui/Input';
import Select from './ui/Select';
import Toggle from './ui/Toggle';
import SegmentedControl from './ui/SegmentedControl';
import CategoryBadge from './CategoryBadge';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { PAYMENT_MODES } from '../utils/constants';
import {
    detectHeaderAndMapping,
    loadImportPreset,
    readSpreadsheetFile,
    saveImportPreset,
    transformRowsForImport,
} from '../utils/excel';
import { cn } from '../utils/cn';

const MAPPING_FIELDS = [
    { key: 'date', label: 'Date Column', required: true },
    { key: 'title', label: 'Title / Description', required: true },
    { key: 'amount', label: 'Single Amount', required: false },
    { key: 'debit', label: 'Debit / Outflow', required: false },
    { key: 'credit', label: 'Credit / Inflow', required: false },
    { key: 'category', label: 'Category (optional)', required: false },
    { key: 'paymentMode', label: 'Wallet / Mode', required: false },
    { key: 'notes', label: 'Notes / Ref', required: false },
];

export const ExcelImportModal = ({ open, onClose }) => {
    const { categories, categoryMap, groupedSelectOptions, formatCurrency, bumpData, notify, isAuthenticated } = useApp();
    const fileRef = useRef(null);

    const [step, setStep] = useState(1); // 1: upload/map, 2: rules/preview, 3: done
    const [sheets, setSheets] = useState([]);
    const [sheetIdx, setSheetIdx] = useState(0);
    const [headerRowIndex, setHeaderRowIndex] = useState(0);
    const [mapping, setMapping] = useState({ date: -1, title: -1, amount: -1, debit: -1, credit: -1, category: -1, paymentMode: -1, notes: -1 });
    const [options, setOptions] = useState(() => ({
        ...loadImportPreset(),
        skipFooterRows: 0,
        filterFrom: '',
        filterTo: '',
        markFixed: false,
    }));
    const [fileName, setFileName] = useState('');
    const [existingExpenses, setExistingExpenses] = useState([]);
    const [rowOverrides, setRowOverrides] = useState({});
    const [newRule, setNewRule] = useState({ keyword: '', category: 'dining' });
    const [loadingFile, setLoadingFile] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);

    const currentSheet = sheets[sheetIdx] || null;
    const headers = useMemo(() => {
        if (!currentSheet) return [];
        const row = currentSheet.data[headerRowIndex] || [];
        return row.map((v, idx) => ({ value: String(idx), label: `${String(v ?? '').trim() || `Column ${idx + 1}`}` }));
    }, [currentSheet, headerRowIndex]);

    const previewRows = useMemo(() => {
        if (!currentSheet) return [];
        const base = transformRowsForImport({
            rows: currentSheet.data,
            headerRowIndex,
            mapping,
            options,
            categories,
            existingExpenses,
        });
        return base.map((row) => (rowOverrides[row.rowNumber] ? { ...row, ...rowOverrides[row.rowNumber] } : row));
    }, [currentSheet, headerRowIndex, mapping, options, categories, existingExpenses, rowOverrides]);

    const stats = useMemo(() => {
        const ready = previewRows.filter((r) => r.status === 'ready');
        return {
            readyCount: ready.length,
            readyTotal: ready.reduce((s, r) => s + Number(r.amount || 0), 0),
            duplicateCount: previewRows.filter((r) => r.status === 'duplicate').length,
            skippedCount: previewRows.filter((r) => r.status === 'skipped').length,
            errorCount: previewRows.filter((r) => r.status === 'error').length,
        };
    }, [previewRows]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const handleFile = async (file) => {
        if (!file) return;
        try {
            setLoadingFile(true);
            setRowOverrides({});
            const parsedSheets = await readSpreadsheetFile(file);
            if (!parsedSheets.length || !parsedSheets[0].data.length) {
                notify('That file looks empty.', 'error');
                return;
            }
            setFileName(file.name);
            setSheets(parsedSheets);
            setSheetIdx(0);
            const detected = detectHeaderAndMapping(parsedSheets[0].data);
            setHeaderRowIndex(detected.headerRowIndex);
            setMapping(detected.mapping);

            // Load existing expenses for accurate duplicate preview
            const ex = await api.expenses.exportRows({});
            setExistingExpenses(ex.data || []);
            notify(`Loaded ${parsedSheets[0].data.length} rows from ${file.name}`);
        } catch (err) {
            notify(err.message || 'Could not read Excel/CSV file', 'error');
        } finally {
            setLoadingFile(false);
        }
    };

    const handleSheetChange = (nextIdx) => {
        setSheetIdx(nextIdx);
        setRowOverrides({});
        const detected = detectHeaderAndMapping(sheets[nextIdx]?.data || []);
        setHeaderRowIndex(detected.headerRowIndex);
        setMapping(detected.mapping);
    };

    const addCustomRule = () => {
        const kw = newRule.keyword.trim();
        if (!kw) return;
        setOptions((p) => {
            const next = { ...p, customRules: [...(p.customRules || []), { keyword: kw, category: newRule.category }] };
            saveImportPreset(next);
            return next;
        });
        setNewRule((r) => ({ ...r, keyword: '' }));
    };

    const removeCustomRule = (idx) => {
        setOptions((p) => {
            const next = { ...p, customRules: (p.customRules || []).filter((_, i) => i !== idx) };
            saveImportPreset(next);
            return next;
        });
    };

    const updateOption = (patch) => {
        setOptions((p) => {
            const next = { ...p, ...patch };
            saveImportPreset({
                dateFormat: next.dateFormat,
                amountMode: next.amountMode,
                ignoreCredits: next.ignoreCredits,
                invertSigns: next.invertSigns,
                skipDuplicates: next.skipDuplicates,
                importGrain: next.importGrain,
                defaultCategory: next.defaultCategory,
                defaultPaymentMode: next.defaultPaymentMode,
                customRules: next.customRules,
            });
            return next;
        });
    };

    const handleImport = async () => {
        const readyItems = previewRows
            .filter((r) => r.status === 'ready')
            .map((r) => ({
                title: r.title,
                amount: r.amount,
                category: r.category,
                paymentMode: r.paymentMode,
                date: r.date,
                notes: r.notes || '',
                isFixed: Boolean(r.isFixed),
            }));
        if (!readyItems.length) {
            notify('No valid rows ready to import.', 'error');
            return;
        }
        try {
            setImporting(true);
            const res = await api.expenses.importBulk({
                items: readyItems,
                skipDuplicates: options.skipDuplicates,
            });
            setImportResult(res.data);
            setStep(3);
            bumpData();
            notify(`Imported ${res.data.imported} expense${res.data.imported === 1 ? '' : 's'}!`);
        } catch (err) {
            notify(err.message || 'Import failed', 'error');
        } finally {
            setImporting(false);
        }
    };

    const resetAndClose = () => {
        setStep(1);
        setSheets([]);
        setFileName('');
        setRowOverrides({});
        setImportResult(null);
        onClose();
    };

    return createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[3px]" onClick={resetAndClose} />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Import from Excel or CSV"
                className="relative z-10 w-full max-w-4xl max-h-[92vh] rounded-3xl liquid-panel flex flex-col overflow-hidden animate-fade-up"
            >
                {/* Header */}
                <div className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                            <FileSpreadsheet className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold font-display text-t1">Smart Excel / CSV Import</h2>
                            <p className="text-[11px] text-t3">
                                Importing into <strong className={isAuthenticated ? 'text-emerald-500' : 'text-amber-500'}>{isAuthenticated ? 'your private workspace' : 'Test Walkthrough'}</strong> · Auto-detects columns, dates & categories
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={resetAndClose}
                        className="h-8 w-8 rounded-full bg-hover flex items-center justify-center text-t2 hover:text-t1 cursor-pointer"
                        aria-label="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {step === 1 && (
                        <>
                            {/* Dropzone */}
                            <div
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    handleFile(e.dataTransfer.files?.[0]);
                                }}
                                onClick={() => fileRef.current?.click()}
                                className="rounded-2xl border-2 border-dashed border-line hover:border-teal-500/60 bg-field/60 p-7 text-center transition-colors cursor-pointer"
                            >
                                <input
                                    ref={fileRef}
                                    type="file"
                                    accept=".xlsx,.csv,.tsv,.txt"
                                    className="hidden"
                                    onChange={(e) => handleFile(e.target.files?.[0])}
                                />
                                <Upload className="w-7 h-7 text-teal-500 mx-auto mb-2" />
                                <p className="text-sm font-semibold text-t1">
                                    {loadingFile ? 'Reading spreadsheet...' : fileName || 'Drop any .xlsx, .csv, or .tsv file here'}
                                </p>
                                <p className="text-xs text-t3 mt-1">
                                    Supports bank statements, Spendee exports, personal trackers & multi-sheet Excel workbooks.
                                </p>
                            </div>

                            {currentSheet && (
                                <div className="space-y-5 animate-fade-in">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {sheets.length > 1 && (
                                            <Select
                                                label="Sheet"
                                                value={String(sheetIdx)}
                                                onChange={(e) => handleSheetChange(Number(e.target.value))}
                                                options={sheets.map((s, i) => ({ value: String(i), label: `${s.sheet} (${s.data.length} rows)` }))}
                                            />
                                        )}
                                        <Input
                                            label="Header Row #"
                                            type="number"
                                            min="1"
                                            max={Math.max(1, currentSheet.data.length)}
                                            value={String(headerRowIndex + 1)}
                                            onChange={(e) => setHeaderRowIndex(Math.max(0, Number(e.target.value) - 1))}
                                        />
                                        <Select
                                            label="Date Format"
                                            value={options.dateFormat}
                                            onChange={(e) => updateOption({ dateFormat: e.target.value })}
                                            options={[
                                                { value: 'auto', label: 'Auto-detect (DMY/ISO/Excel)' },
                                                { value: 'DMY', label: 'DD/MM/YYYY' },
                                                { value: 'MDY', label: 'MM/DD/YYYY' },
                                            ]}
                                        />
                                    </div>

                                    <div>
                                        <p className="text-xs font-bold uppercase tracking-wider text-t3 mb-2.5 flex items-center gap-1.5">
                                            <Sparkles className="w-3.5 h-3.5 text-teal-500" />
                                            Detected Column Mapping
                                        </p>
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                            {MAPPING_FIELDS.map((f) => (
                                                <Select
                                                    key={f.key}
                                                    label={f.label}
                                                    value={String(mapping[f.key])}
                                                    onChange={(e) => setMapping((m) => ({ ...m, [f.key]: Number(e.target.value) }))}
                                                    options={[
                                                        { value: '-1', label: '— Not mapped —' },
                                                        ...headers,
                                                    ]}
                                                />
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                        <Select
                                            label="Format / Granularity"
                                            value={options.importGrain}
                                            onChange={(e) => updateOption({ importGrain: e.target.value })}
                                            options={[
                                                { value: 'raw', label: 'Individual Transactions' },
                                                { value: 'day', label: 'Summarize by Day' },
                                                { value: 'week', label: 'Summarize by Week' },
                                                { value: 'month', label: 'Summarize by Month' },
                                                { value: 'year', label: 'Summarize by Year' },
                                            ]}
                                        />
                                        <Select
                                            label="Amount Mode"
                                            value={options.amountMode}
                                            onChange={(e) => updateOption({ amountMode: e.target.value })}
                                            options={[
                                                { value: 'auto', label: 'Auto (Debit if present)' },
                                                { value: 'single', label: 'Single Amount Column' },
                                                { value: 'split', label: 'Split Debit / Credit' },
                                            ]}
                                        />
                                        <Select
                                            label="Default Category"
                                            value={options.defaultCategory}
                                            onChange={(e) => updateOption({ defaultCategory: e.target.value })}
                                            groups={groupedSelectOptions}
                                        />
                                        <Select
                                            label="Default Wallet"
                                            value={options.defaultPaymentMode}
                                            onChange={(e) => updateOption({ defaultPaymentMode: e.target.value })}
                                            options={PAYMENT_MODES.map((m) => ({ value: m.id, label: m.label }))}
                                        />
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    {step === 2 && (
                        <div className="space-y-5 animate-fade-in">
                            {/* Custom conversion toggles & date filter */}
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                <div className="rounded-2xl border border-line bg-field/50 p-4 space-y-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-t3">Custom Rules & Filters</p>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        <Input
                                            label="From Date (optional)"
                                            type="date"
                                            value={options.filterFrom}
                                            onChange={(e) => updateOption({ filterFrom: e.target.value })}
                                        />
                                        <Input
                                            label="To Date (optional)"
                                            type="date"
                                            value={options.filterTo}
                                            onChange={(e) => updateOption({ filterTo: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2.5 pt-1">
                                        <Toggle
                                            checked={options.skipDuplicates}
                                            onChange={(v) => updateOption({ skipDuplicates: v })}
                                            label="Skip duplicate transactions"
                                            description="Matches existing date + title + amount."
                                        />
                                        <Toggle
                                            checked={options.ignoreCredits}
                                            onChange={(v) => updateOption({ ignoreCredits: v })}
                                            label="Ignore Credit / Inflow rows"
                                            description="Only import outgoing expenses from bank statements."
                                        />
                                        <Toggle
                                            checked={Boolean(options.invertSigns)}
                                            onChange={(v) => updateOption({ invertSigns: v })}
                                            label="Invert signs (+/-)"
                                            description="Flip sign on single-column bank exports where expenses are negative."
                                        />
                                        <Toggle
                                            checked={options.markFixed}
                                            onChange={(v) => updateOption({ markFixed: v })}
                                            label="Mark imported rows as Fixed bills"
                                        />
                                        <Input
                                            label="Skip Footer Rows"
                                            type="number"
                                            min="0"
                                            max="50"
                                            value={String(options.skipFooterRows || 0)}
                                            onChange={(e) => updateOption({ skipFooterRows: Math.max(0, Number(e.target.value) || 0) })}
                                        />
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-line bg-field/50 p-4 space-y-3">
                                    <p className="text-xs font-bold uppercase tracking-wider text-t3">Custom Keyword → Category Rules</p>
                                    <div className="flex gap-2 items-end">
                                        <div className="flex-1">
                                            <Input
                                                label="Keyword"
                                                placeholder="e.g. Starbucks, Zomato..."
                                                value={newRule.keyword}
                                                onChange={(e) => setNewRule((r) => ({ ...r, keyword: e.target.value }))}
                                            />
                                        </div>
                                        <div className="w-40">
                                            <Select
                                                label="Category"
                                                value={newRule.category}
                                                onChange={(e) => setNewRule((r) => ({ ...r, category: e.target.value }))}
                                                groups={groupedSelectOptions}
                                            />
                                        </div>
                                        <Button pill size="sm" onClick={addCustomRule} className="h-10">
                                            <Plus className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                        {(options.customRules || []).length === 0 ? (
                                            <p className="text-[11px] text-t3">Built-in smart rules cover Swiggy, Uber, Rent, SIP, Netflix, Amazon & more.</p>
                                        ) : (
                                            (options.customRules || []).map((r, i) => (
                                                <span key={`${r.keyword}-${i}`} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-active)] border border-line text-xs text-t1">
                                                    <span>{r.keyword} → {categoryMap.get(r.category)?.label || r.category}</span>
                                                    <button type="button" onClick={() => removeCustomRule(i)} className="text-t3 hover:text-rose-500 cursor-pointer">
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </span>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Preview Summary */}
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-500 font-semibold tabular-nums">
                                    {stats.readyCount} ready · {formatCurrency(stats.readyTotal)}
                                </span>
                                {stats.duplicateCount > 0 && (
                                    <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-500 font-semibold tabular-nums">
                                        {stats.duplicateCount} duplicate{stats.duplicateCount === 1 ? '' : 's'}
                                    </span>
                                )}
                                {stats.skippedCount > 0 && (
                                    <span className="px-2.5 py-1 rounded-full bg-field border border-line text-t3 tabular-nums">
                                        {stats.skippedCount} skipped
                                    </span>
                                )}
                                {stats.errorCount > 0 && (
                                    <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-500 font-semibold tabular-nums">
                                        {stats.errorCount} invalid
                                    </span>
                                )}
                                <span className="ml-auto text-[11px] text-t3">
                                    <SegmentedControl
                                        size="sm"
                                        value={options.importGrain}
                                        onChange={(v) => updateOption({ importGrain: v })}
                                        options={[
                                            { value: 'raw', label: 'Raw' },
                                            { value: 'day', label: 'Day' },
                                            { value: 'week', label: 'Week' },
                                            { value: 'month', label: 'Month' },
                                            { value: 'year', label: 'Year' },
                                        ]}
                                    />
                                </span>
                            </div>

                            {/* Preview Table */}
                            <div className="rounded-2xl border border-line overflow-hidden max-h-72 overflow-y-auto">
                                <table className="w-full text-xs">
                                    <thead className="sticky top-0 bg-[var(--surface-solid)] border-b border-line text-t3">
                                        <tr>
                                            <th className="text-left px-3 py-2 font-semibold">Date</th>
                                            <th className="text-left px-3 py-2 font-semibold">Title</th>
                                            <th className="text-left px-3 py-2 font-semibold">Category</th>
                                            <th className="text-right px-3 py-2 font-semibold">Amount</th>
                                            <th className="text-left px-3 py-2 font-semibold">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--border-subtle)]">
                                        {previewRows.slice(0, 100).map((row, idx) => {
                                            const cat = categoryMap.get(row.category);
                                            return (
                                                <tr key={`${row.rowNumber}-${idx}`} className={cn(row.status !== 'ready' && 'opacity-55')}>
                                                    <td className="px-3 py-2 tabular-nums whitespace-nowrap">{row.date || '—'}</td>
                                                    <td className="px-3 py-2 max-w-[180px] truncate font-medium text-t1">{row.title}</td>
                                                    <td className="px-3 py-2">
                                                        {row.status === 'ready' ? (
                                                            <div className="flex items-center gap-1.5">
                                                                {cat && <CategoryBadge icon={cat.icon} color={cat.color} size="xs" />}
                                                                <select
                                                                    value={row.category}
                                                                    onChange={(e) =>
                                                                        setRowOverrides((o) => ({
                                                                            ...o,
                                                                            [row.rowNumber]: { category: e.target.value },
                                                                        }))
                                                                    }
                                                                    className="bg-field border border-line rounded-lg px-1.5 py-0.5 text-[11px] text-t1"
                                                                >
                                                                    {categories.map((c) => (
                                                                        <option key={c.id} value={c.id}>{c.label}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                        ) : (
                                                            <span className="text-t3">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                                                        {Number.isFinite(row.amount) ? formatCurrency(row.amount) : '—'}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap">
                                                        {row.status === 'ready' ? (
                                                            <span className="text-emerald-500 font-medium">Ready</span>
                                                        ) : row.status === 'error' ? (
                                                            <span className="inline-flex items-center gap-1 text-rose-500">
                                                                <AlertTriangle className="w-3 h-3" />
                                                                {row.reason}
                                                            </span>
                                                        ) : (
                                                            <span className="text-t3">{row.reason}</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            {previewRows.length > 100 && (
                                <p className="text-[11px] text-t3 text-center">
                                    Showing first 100 of <strong className="text-t1">{previewRows.length}</strong> rows in preview. All <strong className="text-t1">{stats.readyCount}</strong> ready row{stats.readyCount === 1 ? '' : 's'} will be imported.
                                </p>
                            )}
                        </div>
                    )}

                    {step === 3 && importResult && (
                        <div className="py-10 text-center space-y-3 animate-fade-in">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                            <h3 className="text-xl font-bold font-display text-t1">Import Complete!</h3>
                            <p className="text-sm text-t2">
                                Added <strong className="text-emerald-500">{importResult.imported}</strong> expense{importResult.imported === 1 ? '' : 's'} into{' '}
                                <strong>{isAuthenticated ? 'your private workspace' : 'Test Walkthrough'}</strong>.
                                {importResult.skippedDuplicates > 0 && ` Skipped ${importResult.skippedDuplicates} duplicate${importResult.skippedDuplicates === 1 ? '' : 's'}.`}
                            </p>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-5 py-4 border-t border-line flex items-center justify-between gap-2 bg-[var(--surface-solid)]/80">
                    <div>
                        {step === 2 && (
                            <Button pill variant="ghost" size="sm" onClick={() => setStep(1)}>
                                <ArrowLeft className="w-3.5 h-3.5" />
                                Back to Mapping
                            </Button>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <Button pill variant="ghost" size="sm" onClick={resetAndClose}>
                            {step === 3 ? 'Done' : 'Cancel'}
                        </Button>
                        {step === 1 && (
                            <Button
                                pill
                                size="sm"
                                disabled={!currentSheet || mapping.date < 0 || (mapping.amount < 0 && mapping.debit < 0)}
                                onClick={() => setStep(2)}
                            >
                                Preview & Rules
                                <ArrowRight className="w-3.5 h-3.5" />
                            </Button>
                        )}
                        {step === 2 && (
                            <Button
                                pill
                                size="sm"
                                isLoading={importing}
                                disabled={stats.readyCount === 0}
                                onClick={handleImport}
                            >
                                Import {stats.readyCount} Expense{stats.readyCount === 1 ? '' : 's'}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>,
        document.body,
    );
};
