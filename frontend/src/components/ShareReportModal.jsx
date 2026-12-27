import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    Share2,
    Copy,
    Check,
    ExternalLink,
    Mail,
    MessageCircle,
    FileSpreadsheet,
    Printer,
    Trash2,
    Link2,
} from 'lucide-react';
import Button from './ui/Button';
import { api } from '../api/client';
import { useApp } from '../contexts/useApp';
import { exportRowsToExcel } from '../utils/excel';

const EXPIRY_OPTIONS = [
    { label: '7 days', value: 7 },
    { label: '30 days', value: 30 },
    { label: '90 days', value: 90 },
    { label: 'Never', value: null },
];

const buildShareUrl = (token) => {
    const isHash = import.meta.env.VITE_DEMO_MODE === 'true';
    const pathWithSlash = window.location.pathname.endsWith('/')
        ? window.location.pathname
        : `${window.location.pathname}/`;
    const base = `${window.location.origin}${pathWithSlash}`;
    return isHash ? `${base}#/shared/${token}` : `${window.location.origin}/shared/${token}`;
};

const openCleanPrintWindow = ({ title, subtitle, excelRows }) => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return false;
    const doc = win.document;
    doc.title = title || 'SpendWise Report';

    const style = doc.createElement('style');
    style.textContent = `
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; margin: 32px; }
        h1 { font-size: 22px; margin: 0 0 4px; }
        p.sub { color: #475569; font-size: 13px; margin: 0 0 20px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 8px 10px; }
        th { background: #f1f5f9; font-weight: 600; }
        @media print { body { margin: 16px; } }
    `;
    doc.head.appendChild(style);

    const h1 = doc.createElement('h1');
    h1.textContent = title || 'SpendWise Report';
    doc.body.appendChild(h1);

    if (subtitle) {
        const p = doc.createElement('p');
        p.className = 'sub';
        p.textContent = subtitle;
        doc.body.appendChild(p);
    }

    if (Array.isArray(excelRows) && excelRows.length > 0) {
        const keys = Object.keys(excelRows[0]);
        const table = doc.createElement('table');
        const thead = doc.createElement('thead');
        const headerRow = doc.createElement('tr');
        for (const key of keys) {
            const th = doc.createElement('th');
            th.textContent = key;
            headerRow.appendChild(th);
        }
        thead.appendChild(headerRow);
        table.appendChild(thead);

        const tbody = doc.createElement('tbody');
        for (const row of excelRows) {
            const tr = doc.createElement('tr');
            for (const key of keys) {
                const td = doc.createElement('td');
                td.textContent = row[key] == null ? '' : String(row[key]);
                tr.appendChild(td);
            }
            tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        doc.body.appendChild(table);
    } else {
        const p = doc.createElement('p');
        p.textContent = 'Generate a shareable link first to print the full formatted report view.';
        doc.body.appendChild(p);
    }

    win.focus();
    setTimeout(() => win.print(), 150);
    return true;
};

const ShareReportModal = ({
    open,
    onClose,
    reportType,
    title,
    subtitle = '',
    payload,
    excelRows = null,
    excelSheetName = 'Report',
}) => {
    const { notify } = useApp();
    const [expiresInDays, setExpiresInDays] = useState(30);
    const [creating, setCreating] = useState(false);
    const [created, setCreated] = useState(null);
    const [copied, setCopied] = useState(false);
    const [existing, setExisting] = useState([]);
    const [confirmRevokeToken, setConfirmRevokeToken] = useState(null);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        api.reports
            .listShared()
            .then((res) => {
                if (!cancelled) {
                    setExisting((res.data || []).filter((r) => !r.revoked && r.reportType === reportType).slice(0, 5));
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [open, reportType]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open) return null;

    const shareUrl = created ? buildShareUrl(created.token) : '';
    const shareText = `Check out "${title}" on SpendWise: ${shareUrl}`;

    const handleCreate = async () => {
        try {
            setCreating(true);
            const res = await api.reports.share({
                reportType,
                title,
                subtitle,
                expiresInDays,
                payload,
            });
            setCreated(res.data);
            setExisting((prev) => [{ ...res.data, viewsCount: 0, revoked: false }, ...prev].slice(0, 5));
            notify('Shareable report link created', 'success');
        } catch (err) {
            notify(err.message || 'Failed to create share link', 'error');
        } finally {
            setCreating(false);
        }
    };

    const handleCopy = async (urlToCopy = shareUrl) => {
        try {
            await navigator.clipboard.writeText(urlToCopy);
            setCopied(true);
            notify('Link copied to clipboard', 'success');
            setTimeout(() => setCopied(false), 1800);
        } catch {
            notify('Copy failed — please copy manually', 'error');
        }
    };

    const handleRevoke = async (token) => {
        try {
            await api.reports.revoke(token);
            setExisting((prev) => prev.filter((r) => r.token !== token));
            if (created?.token === token) setCreated(null);
            setConfirmRevokeToken(null);
            notify('Share link revoked', 'success');
        } catch (err) {
            notify(err.message || 'Could not revoke link', 'error');
        }
    };

    const handleExcel = async () => {
        if (!excelRows || !excelRows.length) {
            notify('No tabular rows available for Excel export', 'info');
            return;
        }
        try {
            await exportRowsToExcel({
                rows: excelRows,
                filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`,
                sheetName: excelSheetName,
            });
            notify('Excel report downloaded', 'success');
        } catch (err) {
            notify(err.message || 'Excel export failed', 'error');
        }
    };

    const handlePrint = () => {
        if (shareUrl) {
            window.open(shareUrl, '_blank', 'noopener,noreferrer');
            notify('Opened clean report view — use Ctrl/Cmd+P to print or save as PDF.', 'info');
            return;
        }
        const ok = openCleanPrintWindow({ title, subtitle, excelRows });
        if (!ok) {
            notify('Pop-up blocked — allow pop-ups or generate a share link to print.', 'error');
        }
    };

    return createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Share Report"
                className="w-full max-w-lg rounded-3xl liquid-panel border border-line overflow-hidden shadow-2xl"
            >
                <div className="flex items-center justify-between px-6 py-4 border-b border-line">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-2xl bg-teal-500/15 flex items-center justify-center">
                            <Share2 className="w-4.5 h-4.5 text-accent" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-t1 font-display">Share Report</h3>
                            <p className="text-xs text-t3 truncate max-w-[260px]">{title}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-8 w-8 rounded-xl hover:bg-hover flex items-center justify-center text-t3 hover:text-t1 cursor-pointer"
                        aria-label="Close"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                    {!created ? (
                        <div className="space-y-4">
                            <div>
                                <p className="text-xs font-semibold text-t2 mb-2">Link Expiry</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {EXPIRY_OPTIONS.map((opt) => (
                                        <button
                                            key={opt.label}
                                            type="button"
                                            onClick={() => setExpiresInDays(opt.value)}
                                            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                                expiresInDays === opt.value
                                                    ? 'bg-teal-500/15 border-teal-500/40 text-accent'
                                                    : 'bg-field border-line text-t2 hover:text-t1'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <p className="text-xs text-t3 leading-relaxed">
                                Creates a read-only snapshot link you can send to family, friends, or co-hosts. They can view it without signing in.
                            </p>
                            <Button pill size="md" onClick={handleCreate} disabled={creating} className="w-full justify-center">
                                <Link2 className="w-4 h-4" />
                                {creating ? 'Creating Link...' : 'Generate Shareable Link'}
                            </Button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-field border border-line">
                                <input
                                    type="text"
                                    readOnly
                                    aria-label="Shareable report URL"
                                    value={shareUrl}
                                    className="flex-1 bg-transparent text-xs text-t1 font-mono focus:outline-none min-w-0"
                                />
                                <Button pill size="sm" onClick={() => handleCopy()}>
                                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                    {copied ? 'Copied' : 'Copy'}
                                </Button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                <a
                                    href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-field hover:bg-hover text-xs font-medium text-t1"
                                >
                                    <MessageCircle className="w-3.5 h-3.5 text-emerald-500" />
                                    WhatsApp
                                </a>
                                <a
                                    href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(shareText)}`}
                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-field hover:bg-hover text-xs font-medium text-t1"
                                >
                                    <Mail className="w-3.5 h-3.5 text-blue-500" />
                                    Email
                                </a>
                                <a
                                    href={shareUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-line bg-field hover:bg-hover text-xs font-medium text-t1 col-span-2 sm:col-span-1"
                                >
                                    <ExternalLink className="w-3.5 h-3.5 text-accent" />
                                    Preview
                                </a>
                            </div>
                        </div>
                    )}

                    <div className="pt-4 border-t border-line flex flex-wrap gap-2">
                        {excelRows && excelRows.length > 0 && (
                            <Button pill variant="outline" size="sm" onClick={handleExcel}>
                                <FileSpreadsheet className="w-3.5 h-3.5" />
                                Download Excel
                            </Button>
                        )}
                        <Button pill variant="outline" size="sm" onClick={handlePrint}>
                            <Printer className="w-3.5 h-3.5" />
                            {shareUrl ? 'Open Printable View' : 'Print / PDF'}
                        </Button>
                    </div>

                    {existing.length > 0 && (
                        <div className="pt-4 border-t border-line space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-t3">Active Shared Links</p>
                            {existing.map((r) => (
                                <div key={r.token} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-field border border-line">
                                    <div className="min-w-0 flex-1">
                                        <p className="text-xs font-semibold text-t1 truncate">{r.title}</p>
                                        <p className="text-[11px] text-t3">{r.viewsCount || 0} views{r.expiresAt ? ` · Expires ${r.expiresAt.slice(0, 10)}` : ' · Never expires'}</p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                        {confirmRevokeToken === r.token ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRevoke(r.token)}
                                                    className="px-2 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                                                >
                                                    Revoke
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmRevokeToken(null)}
                                                    className="px-2 py-1 rounded-lg bg-hover text-t2 text-[11px] font-medium cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <a
                                                    href={buildShareUrl(r.token)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="h-7 w-7 rounded-lg hover:bg-hover flex items-center justify-center text-t3 hover:text-t1"
                                                    aria-label={`Open ${r.title}`}
                                                    title="Open link"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => handleCopy(buildShareUrl(r.token))}
                                                    className="h-7 w-7 rounded-lg hover:bg-hover flex items-center justify-center text-t3 hover:text-t1 cursor-pointer"
                                                    aria-label={`Copy link for ${r.title}`}
                                                    title="Copy link"
                                                >
                                                    <Copy className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmRevokeToken(r.token)}
                                                    className="h-7 w-7 rounded-lg hover:bg-rose-500/15 flex items-center justify-center text-t3 hover:text-rose-500 cursor-pointer"
                                                    aria-label={`Revoke link for ${r.title}`}
                                                    title="Revoke link"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default ShareReportModal;
