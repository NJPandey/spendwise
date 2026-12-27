import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, AlertTriangle, AlertCircle, Info, CheckCircle2, Check, X } from 'lucide-react';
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

const formatRelativeTime = (iso) => {
    if (!iso) return null;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    const diffMs = Date.now() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return `${diffDay}d ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const NotificationCenter = () => {
    const { dataVersion } = useApp();
    const [open, setOpen] = useState(false);
    const [alerts, setAlerts] = useState([]);
    const [collabNotifs, setCollabNotifs] = useState([]);
    const [readIds, setReadIds] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    });

    const fetchNotifications = useCallback(() => {
        let cancelled = false;
        api.insights
            .notifications(getCurrentMonthKey())
            .then((res) => { if (!cancelled) setAlerts(res.data || []); })
            .catch(() => {});
        api.collabNotifications
            .list()
            .then((res) => { if (!cancelled) setCollabNotifs(res.data || []); })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    // Fetch on mount and when dataVersion changes
    useEffect(() => fetchNotifications(), [dataVersion, fetchNotifications]);

    // Re-fetch only when opening the popover (never on close)
    useEffect(() => {
        if (!open) return undefined;
        return fetchNotifications();
    }, [open, fetchNotifications]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);

    const readSet = new Set(readIds);
    const merged = [
        ...collabNotifs.map((n) => ({
            ...n,
            isCollab: true,
            isUnread: !n.isRead,
        })),
        ...alerts.map((a) => ({
            ...a,
            isCollab: false,
            isUnread: !readSet.has(a.id),
        })),
    ];
    const unreadCount = merged.filter((item) => item.isUnread).length;
    const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);

    const markAllRead = () => {
        const next = Array.from(new Set([...readIds, ...alerts.map((a) => a.id)]));
        setReadIds(next);
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
            // ignore storage errors
        }
        api.collabNotifications
            .markAllRead()
            .then(() => setCollabNotifs((prev) => prev.map((n) => ({ ...n, isRead: true }))))
            .catch(() => {});
    };

    const markOneRead = (item) => {
        if (item.isCollab) {
            if (!item.isRead) {
                api.collabNotifications
                    .markRead(item.id)
                    .then(() => setCollabNotifs((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))))
                    .catch(() => {});
            }
            return;
        }
        if (readSet.has(item.id)) return;
        const next = [...readIds, item.id];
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
                aria-expanded={open}
            >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums">
                        {badgeLabel}
                    </span>
                )}
            </button>

            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
                    <div
                        role="dialog"
                        aria-label="Notifications"
                        className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-11 w-[calc(100vw-1.5rem)] sm:w-96 max-h-[75vh] z-50 rounded-2xl liquid-panel overflow-hidden animate-fade-in flex flex-col"
                    >
                        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                            <div>
                                <h3 className="text-sm font-semibold text-t1">Notifications</h3>
                                <p className="text-[11px] text-t3">Budget pace & split updates</p>
                            </div>
                            <div className="flex items-center gap-2">
                                {unreadCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={markAllRead}
                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:opacity-80 cursor-pointer"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                        Mark read
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    className="h-7 w-7 rounded-lg hover:bg-hover flex items-center justify-center text-t3 hover:text-t1 cursor-pointer"
                                    aria-label="Close notifications"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>

                        <div className="overflow-y-auto divide-y divide-[var(--border-subtle)] flex-1">
                            {merged.length === 0 ? (
                                <div className="px-5 py-10 text-center text-xs text-t3">
                                    All caught up! No budget warnings or split updates.
                                </div>
                            ) : (
                                merged.map((a) => {
                                    const meta = LEVEL_META[a.level] || LEVEL_META.info;
                                    const Icon = meta.icon;
                                    const isUnread = a.isUnread;
                                    const relTime = formatRelativeTime(a.createdAt || a.timestamp);
                                    return (
                                        <Link
                                            key={`${a.isCollab ? 'c' : 'a'}-${a.id}`}
                                            to={a.actionPath || '/splits'}
                                            onClick={() => {
                                                markOneRead(a);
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
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {relTime && <span className="text-[11px] text-t3 tabular-nums">{relTime}</span>}
                                                        {isUnread && <span className="w-2 h-2 rounded-full bg-teal-500" />}
                                                    </div>
                                                </div>
                                                <p className="text-[11px] text-t2 mt-0.5 leading-relaxed">{a.message}</p>
                                                <span className="inline-block mt-1.5 text-[11px] font-medium text-accent">
                                                    {a.actionLabel || 'View'} →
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
