import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Wallet, Printer, ArrowRight, CheckCircle2, AlertTriangle, Users, Calendar } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { api } from '../api/client';

const STATUS_LABELS = {
    planned: 'Planned',
    booked: 'Booked',
    deposit_paid: 'Token Paid',
    paid: 'Paid in Full',
};

const fmt = (n, currency = 'INR') =>
    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(Number(n) || 0));

const SharedReport = () => {
    const { token } = useParams();
    const [report, setReport] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;
        api.reports
            .getPublic(token)
            .then((res) => {
                if (!cancelled) setReport(res.data);
            })
            .catch((err) => {
                if (!cancelled) setError(err.message || 'Shared report not found.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [token]);

    if (loading) {
        return <div className="min-h-screen flex items-center justify-center text-xs text-t3">Loading shared report...</div>;
    }

    if (error || !report) {
        return (
            <div className="min-h-screen flex items-center justify-center p-6">
                <Card className="max-w-md w-full p-8 text-center">
                    <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-3" />
                    <h1 className="text-lg font-bold text-t1 mb-1">Report Unavailable</h1>
                    <p className="text-xs text-t2 mb-5">{error || 'This link may have expired or been revoked.'}</p>
                    <Link to="/">
                        <Button pill size="sm">Open SpendWise</Button>
                    </Link>
                </Card>
            </div>
        );
    }

    const p = report.payload || {};
    const currency = p.currency || 'INR';

    return (
        <div className="min-h-screen py-8 px-4 sm:px-8 max-w-4xl mx-auto space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Link to="/" className="inline-flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-2xl btn-liquid-primary flex items-center justify-center">
                        <Wallet className="w-4.5 h-4.5 text-white" />
                    </div>
                    <div>
                        <span className="text-sm font-bold font-display text-t1 block leading-tight">SpendWise</span>
                        <span className="text-[11px] text-t3">Read-Only Shared Snapshot</span>
                    </div>
                </Link>
                <Button pill variant="outline" size="sm" onClick={() => window.print()} className="print:hidden">
                    <Printer className="w-3.5 h-3.5" />
                    Print / PDF
                </Button>
            </div>

            <Card className="p-6 sm:p-8 space-y-2">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-500 text-[11px] font-semibold uppercase">
                    {report.reportType.replace('_', ' ')}
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">{report.title}</h1>
                {report.subtitle && <p className="text-sm text-t2">{report.subtitle}</p>}
                <p className="text-xs text-t3 pt-1">
                    Shared by <strong className="text-t2">{report.createdByName}</strong> · Generated {report.createdAt?.slice(0, 10)} · {report.viewsCount} view{report.viewsCount === 1 ? '' : 's'}
                </p>
            </Card>

            {report.reportType === 'monthly_expense' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Card className="p-5">
                            <p className="text-xs text-t3">Health Score</p>
                            <p className="text-2xl font-bold text-t1 mt-1 tabular-nums">{p.healthScore ?? '—'}<span className="text-sm font-normal text-t3"> / 100</span></p>
                        </Card>
                        <Card className="p-5">
                            <p className="text-xs text-t3">Total Spent</p>
                            <p className="text-2xl font-bold text-t1 mt-1 tabular-nums">{fmt(p.totalSpent ?? 0, currency)}</p>
                        </Card>
                        <Card className="p-5">
                            <p className="text-xs text-t3">Month</p>
                            <p className="text-2xl font-bold text-t1 mt-1">{p.monthKey || '—'}</p>
                        </Card>
                    </div>
                    {Array.isArray(p.categories) && p.categories.length > 0 && (
                        <Card className="p-5">
                            <h2 className="text-sm font-bold text-t1 mb-3">Category Breakdown</h2>
                            <div className="divide-y divide-[var(--border-subtle)]">
                                {p.categories.map((c, idx) => (
                                    <div key={idx} className="flex items-center justify-between py-2.5 text-sm">
                                        <span className="text-t1 font-medium">{c.name}</span>
                                        <span className="font-semibold text-t1 tabular-nums">{fmt(c.actual, currency)}</span>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            )}

            {report.reportType === 'split_settlement' && (
                <div className="space-y-5">
                    <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <p className="text-xs text-t3">Included Total</p>
                            <p className="text-2xl font-bold text-t1 tabular-nums">{fmt(p.totalIncluded ?? p.totalSpent ?? 0, currency)}</p>
                        </div>
                        <div className="text-right">
                            <p className="text-xs text-t3">Expenses Count</p>
                            <p className="text-lg font-bold text-t1 tabular-nums">{p.expenseCount ?? 0}</p>
                        </div>
                    </Card>
                    {Array.isArray(p.transfers) && (
                        <Card className="p-5 space-y-3">
                            <h2 className="text-sm font-bold text-t1">Suggested Settlements</h2>
                            {p.transfers.length === 0 ? (
                                <p className="text-xs text-emerald-500 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4" /> Everyone is completely settled up!
                                </p>
                            ) : (
                                p.transfers.map((t, i) => (
                                    <div key={i} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-field border border-line text-sm">
                                        <span className="flex items-center gap-2 text-t1 font-medium">
                                            {t.fromName} <ArrowRight className="w-3.5 h-3.5 text-teal-500" /> {t.toName}
                                        </span>
                                        <span className="font-bold text-teal-500 tabular-nums">{fmt(t.amount, currency)}</span>
                                    </div>
                                ))
                            )}
                        </Card>
                    )}
                    {Array.isArray(p.balances) && p.balances.length > 0 && (
                        <Card className="p-5">
                            <h2 className="text-sm font-bold text-t1 mb-3">Member Net Balances</h2>
                            <div className="divide-y divide-[var(--border-subtle)]">
                                {p.balances.map((b, i) => (
                                    <div key={i} className="flex items-center justify-between py-2.5 text-sm">
                                        <span className="text-t1 font-medium">{b.name}</span>
                                        <span className={`font-semibold tabular-nums ${b.net > 0 ? 'text-emerald-500' : b.net < 0 ? 'text-rose-500' : 'text-t3'}`}>
                                            {b.net > 0 ? `+${fmt(b.net, currency)}` : fmt(b.net, currency)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            )}

            {report.reportType === 'event_plan' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Card className="p-5">
                            <p className="text-xs text-t3 flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Event Date</p>
                            <p className="text-lg font-bold text-t1 mt-1">{p.eventDate || '—'}</p>
                        </Card>
                        <Card className="p-5">
                            <p className="text-xs text-t3">Actual / Planned</p>
                            <p className="text-lg font-bold text-t1 mt-1 tabular-nums">{fmt(p.summary?.totalActual ?? p.stats?.totalActual ?? 0, currency)} / {fmt(p.summary?.totalPlanned ?? p.stats?.totalPlanned ?? 0, currency)}</p>
                        </Card>
                        <Card className="p-5">
                            <p className="text-xs text-t3 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" /> Guests Confirmed</p>
                            <p className="text-lg font-bold text-t1 mt-1 tabular-nums">{p.summary?.confirmedGuests ?? p.stats?.confirmedGuests ?? 0} / {p.guestTarget ?? 0}</p>
                        </Card>
                    </div>
                    {Array.isArray(p.budgetItems) && p.budgetItems.length > 0 && (
                        <Card className="p-5">
                            <h2 className="text-sm font-bold text-t1 mb-3">Budget & Vendors</h2>
                            <div className="divide-y divide-[var(--border-subtle)]">
                                {p.budgetItems.map((b, i) => (
                                    <div key={i} className="py-3 space-y-1.5 text-sm">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="font-medium text-t1 truncate">{b.title}</p>
                                                <p className="text-[11px] text-t3">
                                                    {b.category}
                                                    {b.vendorName ? ` · ${b.vendorName}` : ''}
                                                    {b.vendorPhone ? ` (${b.vendorPhone})` : ''}
                                                    {b.advanceAmount > 0 ? ` · Token: ${fmt(b.advanceAmount, currency)}` : ''}
                                                    {' · '}{STATUS_LABELS[b.status] || b.status}
                                                </p>
                                            </div>
                                            <span className="font-semibold text-t1 tabular-nums shrink-0">{fmt(b.actualAmount, currency)} / {fmt(b.plannedAmount, currency)}</span>
                                        </div>
                                        {Array.isArray(b.lineItems) && b.lineItems.length > 0 && (
                                            <div className="pl-3 border-l-2 border-teal-500/30 space-y-0.5 text-[11px] text-t2">
                                                {b.lineItems.map((li, j) => (
                                                    <div key={j} className="flex items-center justify-between gap-2">
                                                        <span>{li.name} ({li.qty} × {fmt(li.unitPrice, currency)})</span>
                                                        <span className="tabular-nums font-medium">{fmt((Number(li.qty) || 1) * (Number(li.unitPrice) || 0), currency)}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </div>
            )}
        </div>
    );
};

export default SharedReport;
