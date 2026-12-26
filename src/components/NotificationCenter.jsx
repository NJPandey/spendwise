import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, AlertTriangle, AlertCircle, Info, CheckCircle2, Check } from 'lucide-react';
import { api } from '../api/client';
import { getCurrentMonthKey } from '../utils/format';
import { useApp } from '../contexts/useApp';
import { cn } from '../utils/cn';

const STORAGE_KEY = 'spendwise_read_alerts';

const LEVEL_META = {
    danger: { icon: AlertTriangle, color: 'text-rose-500', bg: 'bg-rose-500/12' },
    warning: { icon: AlertCircle, color: 'text-amber-500', bg: 'bg-amber-500/12' },
    info: { icon: Info, color: 'text-blue-500', bg: 'bg-blue-500/12' },
    success: { icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-500/12' },
};

const NotificationCenter = () => {
    const { dataVersion } = useApp();
    const [open, setOpen] = useState(false);
    const [alerts, setAlerts] = useState([]);
    const [readIds, setReadIds] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    });

    useEffect(() => {
        api.insights
            .notifications(getCurrentMonthKey())
            .then((res) => setAlerts(res.data || []))
            .catch(() => {});
    }, [dataVersion]);

    const readSet = new Set(readIds);
    const unreadCount = alerts.filter((a) => !readSet.has(a.id)).length;

    const markAllRead = () => {
        const next = alerts.map((a) => a.id);
        setReadIds(next);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // ignore storage errors
        }
    };

    const markOneRead = (id) => {
        if (readSet.has(id)) return;
        const next = [...readIds, id];
        setReadIds(next);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // ignore storage errors
        }
    };

    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="relative h-9 w-9 rounded-xl border border-line bg-field hover:bg-hover flex items-center justify-center text-t2 hover:text-t1 transition-colors cursor-pointer"
                aria-label={`Notifications (${unreadCount} unread)`}
            >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums">
                        {unreadCount}
                    </span>
                )}
            </button>

            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                    <div className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-11 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[75vh] z-50 rounded-2xl liquid-panel overflow-hidden animate-fade-in flex flex-col">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                            <div>
                                <h3 className="text-sm font-semibold text-t1">Notifications</h3>
                                <p className="text-[11px] text-t3">Budget pace & upcoming bills</p>
                            </div>
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={markAllRead}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-500 hover:text-teal-400 cursor-pointer"
                                >
                                    <Check className="w-3.5 h-3.5" />
                                    Mark read
                                </button>
                            )}
                        </div>

                        <div className="overflow-y-auto divide-y divide-[var(--border-subtle)] flex-1">
                            {alerts.length === 0 ? (
                                <div className="px-5 py-10 text-center text-xs text-t3">
                                    All caught up! No budget warnings or urgent bills.
                                </div>
                            ) : (
                                alerts.map((a) => {
                                    const meta = LEVEL_META[a.level] || LEVEL_META.info;
                                    const Icon = meta.icon;
                                    const isUnread = !readSet.has(a.id);
                                    return (
                                        <Link
                                            key={a.id}
                                            to={a.actionPath}
                                            onClick={() => {
                                                markOneRead(a.id);
                                                setOpen(false);
                                            }}
                                            className={cn(
                                                'flex items-start gap-3 px-4 py-3.5 hover:bg-hover transition-colors',
                                                isUnread && 'bg-[var(--surface-active)]',
                                            )}
                                        >
                                            <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5', meta.bg)}>
                                                <Icon className={cn('w-4 h-4', meta.color)} />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-xs font-semibold text-t1 truncate">{a.title}</p>
                                                    {isUnread && <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" />}
                                                </div>
                                                <p className="text-[11px] text-t2 mt-0.5 leading-relaxed">{a.message}</p>
                                                <span className="inline-block mt-1.5 text-[11px] font-medium text-teal-500">
                                                    {a.actionLabel} →
                                                </span>
                                            </div>
                                        </Link>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default NotificationCenter;
