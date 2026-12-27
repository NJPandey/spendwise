import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    PartyPopper,
    Plus,
    Trash2,
    Calendar,
    MapPin,
    Users,
    CheckSquare,
    Square,
    Share2,
    ArrowLeftRight,
    Pencil,
    X,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import LiquidProgress from '../components/ui/LiquidProgress';
import ShareReportModal from '../components/ShareReportModal';
import BudgetItemCard from '../components/BudgetItemCard';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { getTodayKey } from '../utils/format';
import { cn } from '../utils/cn';

const fmtMoney = (n, currency = 'INR') =>
    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(Number(n) || 0));

const RSVP_BADGE = {
    confirmed: 'bg-emerald-500/15 text-emerald-500',
    maybe: 'bg-amber-500/15 text-amber-500',
    invited: 'bg-blue-500/15 text-blue-500',
    declined: 'bg-rose-500/15 text-rose-500',
};

const daysUntil = (dateKey) => {
    if (!dateKey) return null;
    const diff = Math.ceil((new Date(`${dateKey}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff > 0) return `In ${diff} day${diff === 1 ? '' : 's'}`;
    return `${Math.abs(diff)} day${Math.abs(diff) === 1 ? '' : 's'} ago`;
};

const EventPlanner = () => {
    const navigate = useNavigate();
    const { notify, settings, dataVersion } = useApp();
    const [searchParams, setSearchParams] = useSearchParams();
    const [templates, setTemplates] = useState([]);
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeEventId, setActiveEventId] = useState(searchParams.get('event') || null);
    const [tab, setTab] = useState(() => searchParams.get('tab') || 'budget');
    const [statusFilter, setStatusFilter] = useState('all');

    const [showCreate, setShowCreate] = useState(false);
    const [editingEvent, setEditingEvent] = useState(false);
    const [showShare, setShowShare] = useState(false);
    const [newEvent, setNewEvent] = useState({
        title: '',
        type: 'wedding',
        eventDate: getTodayKey(),
        location: '',
        budgetTotal: '',
        guestTarget: '',
        description: '',
        status: 'planning',
        applyTemplate: true,
    });

    const [budgetForm, setBudgetForm] = useState({ category: 'Venue', title: '', plannedAmount: '', vendorName: '' });
    const [guestForm, setGuestForm] = useState({ name: '', groupTag: 'Family', plusOnes: 0, phone: '' });
    const [taskTitle, setTaskTitle] = useState('');

    const loadAll = useCallback(async () => {
        try {
            const [tplRes, evRes] = await Promise.all([api.events.templates(), api.events.list()]);
            setTemplates(tplRes.data || []);
            const list = evRes.data || [];
            setEvents(list);
            setActiveEventId((prev) => (prev && list.some((e) => e.id === prev) ? prev : list[0]?.id || null));
        } catch (err) {
            notify(err.message || 'Failed to load events', 'error');
        } finally {
            setLoading(false);
        }
    }, [notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadAll();
        });
        return () => {
            cancelled = true;
        };
    }, [loadAll, dataVersion]);

    useEffect(() => {
        if (!showCreate && !editingEvent) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setShowCreate(false);
                setEditingEvent(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [showCreate, editingEvent]);

    const activeEvent = useMemo(() => events.find((e) => e.id === activeEventId) || null, [events, activeEventId]);

    const filteredBudgetItems = useMemo(() => {
        if (!activeEvent) return [];
        if (statusFilter === 'all') return activeEvent.budgetItems;
        return activeEvent.budgetItems.filter((b) => b.status === statusFilter);
    }, [activeEvent, statusFilter]);

    const selectEvent = (id) => {
        setActiveEventId(id);
        setSearchParams({ event: id, tab });
    };

    const selectTab = (nextTab) => {
        setTab(nextTab);
        if (activeEventId) setSearchParams({ event: activeEventId, tab: nextTab });
    };

    useEffect(() => {
        const qpEv = searchParams.get('event');
        const qpTab = searchParams.get('tab');
        Promise.resolve().then(() => {
            if (qpEv && events.some((e) => e.id === qpEv)) setActiveEventId(qpEv);
            if (qpTab && ['budget', 'guests', 'tasks'].includes(qpTab)) setTab(qpTab);
        });
    }, [searchParams, events]);

    const startFromTemplate = (type) => {
        const tpl = templates.find((t) => t.type === type);
        setEditingEvent(false);
        setNewEvent({
            title: '',
            type,
            eventDate: getTodayKey(),
            location: '',
            budgetTotal: tpl ? String(tpl.defaultBudget ?? tpl.defaultBudgetTotal ?? '') : '',
            guestTarget: tpl ? String(tpl.defaultGuests ?? tpl.defaultGuestTarget ?? '') : '',
            description: '',
            status: 'planning',
            applyTemplate: true,
        });
        setShowCreate(true);
    };

    const openEditEvent = () => {
        if (!activeEvent) return;
        setNewEvent({
            title: activeEvent.title || '',
            type: activeEvent.type || 'custom',
            eventDate: activeEvent.eventDate || getTodayKey(),
            location: activeEvent.location || '',
            budgetTotal: String(activeEvent.budgetTotal ?? ''),
            guestTarget: String(activeEvent.guestTarget ?? ''),
            description: activeEvent.description || '',
            status: activeEvent.status || 'planning',
            applyTemplate: false,
        });
        setEditingEvent(true);
        setShowCreate(true);
    };

    const handleSubmitEvent = async (e) => {
        e.preventDefault();
        if (!newEvent.title.trim()) return;
        try {
            if (editingEvent && activeEvent) {
                await api.events.update(activeEvent.id, {
                    title: newEvent.title.trim(),
                    type: newEvent.type,
                    eventDate: newEvent.eventDate,
                    location: newEvent.location.trim(),
                    budgetTotal: newEvent.budgetTotal ? Number(newEvent.budgetTotal) : 0,
                    guestTarget: newEvent.guestTarget ? Number(newEvent.guestTarget) : activeEvent.guestTarget,
                    description: newEvent.description.trim(),
                    status: newEvent.status,
                });
                notify('Event details updated', 'success');
                setShowCreate(false);
                setEditingEvent(false);
                await loadAll();
                return;
            }
            const res = await api.events.create({
                title: newEvent.title.trim(),
                type: newEvent.type,
                eventDate: newEvent.eventDate,
                location: newEvent.location.trim(),
                budgetTotal: newEvent.budgetTotal ? Number(newEvent.budgetTotal) : undefined,
                guestTarget: newEvent.guestTarget ? Number(newEvent.guestTarget) : undefined,
                description: newEvent.description.trim(),
                currency: settings.currency || 'INR',
                applyTemplate: newEvent.applyTemplate,
            });
            setShowCreate(false);
            await loadAll();
            selectEvent(res.data.id);
            notify('Event plan created from template', 'success');
        } catch (err) {
            notify(err.message || 'Could not save event', 'error');
        }
    };

    const handleDeleteEvent = async (id) => {
        if (!window.confirm('Delete this event plan?')) return;
        try {
            await api.events.remove(id);
            notify('Event deleted', 'success');
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to delete event', 'error');
        }
    };

    const handleAddBudget = async (e) => {
        e.preventDefault();
        if (!activeEvent || !budgetForm.title.trim()) return;
        try {
            await api.events.addBudgetItem(activeEvent.id, {
                category: budgetForm.category.trim() || 'Others',
                title: budgetForm.title.trim(),
                plannedAmount: Number(budgetForm.plannedAmount || 0),
                vendorName: budgetForm.vendorName.trim(),
            });
            setBudgetForm({ category: 'Venue', title: '', plannedAmount: '', vendorName: '' });
            await loadAll();
            notify('Spending item added', 'success');
        } catch (err) {
            notify(err.message || 'Failed to add budget item', 'error');
        }
    };

    const handleUpdateBudgetItem = async (itemId, patch) => {
        if (!activeEvent) return;
        try {
            await api.events.updateBudgetItem(activeEvent.id, itemId, patch);
            await loadAll();
            notify('Spending details saved', 'success');
        } catch (err) {
            notify(err.message || 'Failed to update spending item', 'error');
        }
    };

    const handleDeleteBudgetItem = async (itemId) => {
        if (!activeEvent) return;
        const item = activeEvent.budgetItems.find((b) => b.id === itemId);
        if (!window.confirm(`Delete spending item "${item?.title || 'this item'}"?`)) return;
        try {
            await api.events.deleteBudgetItem(activeEvent.id, itemId);
            await loadAll();
            notify('Spending item deleted', 'info');
        } catch (err) {
            notify(err.message || 'Failed to delete item', 'error');
        }
    };

    const handleAddGuest = async (e) => {
        e.preventDefault();
        if (!activeEvent || !guestForm.name.trim()) return;
        try {
            await api.events.addGuest(activeEvent.id, {
                name: guestForm.name.trim(),
                groupTag: guestForm.groupTag,
                plusOnes: Number(guestForm.plusOnes || 0),
                phone: guestForm.phone.trim(),
                rsvpStatus: 'invited',
            });
            setGuestForm({ name: '', groupTag: 'Family', plusOnes: 0, phone: '' });
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to add guest', 'error');
        }
    };

    const handleRsvp = async (guestId, status) => {
        if (!activeEvent) return;
        try {
            await api.events.updateGuestRsvp(activeEvent.id, guestId, status);
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to update RSVP', 'error');
        }
    };

    const handleAddTask = async (e) => {
        e.preventDefault();
        if (!activeEvent || !taskTitle.trim()) return;
        try {
            await api.events.addTask(activeEvent.id, { title: taskTitle.trim(), priority: 'normal' });
            setTaskTitle('');
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to add task', 'error');
        }
    };

    const handleToggleTask = async (taskId, completed) => {
        if (!activeEvent) return;
        try {
            await api.events.toggleTask(activeEvent.id, taskId, completed);
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to update task', 'error');
        }
    };

    const handleSyncSplitwise = async () => {
        if (!activeEvent) return;
        try {
            const res = await api.events.syncSplitwise(activeEvent.id);
            notify(res.data.created ? 'Synced to a new Splitwise group!' : 'Opening linked Splitwise group', 'success');
            navigate(`/splits?group=${res.data.group.id}`);
        } catch (err) {
            notify(err.message || 'Failed to sync to Splitwise', 'error');
        }
    };

    const excelRows = useMemo(() => {
        if (!activeEvent) return [];
        return activeEvent.budgetItems.map((b) => ({
            Category: b.category,
            Item: b.title,
            Vendor: b.vendorName || '',
            Phone: b.vendorPhone || '',
            Planned: b.plannedAmount,
            TokenPaid: b.advanceAmount || 0,
            Actual: b.actualAmount,
            BalanceDue: b.balanceDue || 0,
            Status: b.status,
            BreakdownItems: (b.lineItems || []).map((l) => `${l.name} (${l.qty}x${l.unitPrice})`).join('; '),
            Notes: b.notes || '',
        }));
    }, [activeEvent]);

    if (loading) {
        return <div className="py-24 text-center text-xs text-t3">Loading Event Planner...</div>;
    }

    const countdown = activeEvent ? daysUntil(activeEvent.eventDate) : null;

    return (
        <div className="space-y-6 animate-fade-up">
            <Breadcrumbs
                items={[
                    { label: 'Overview', to: '/' },
                    {
                        label: 'Event Planner',
                        to: '/events',
                        onClick: () => {
                            setTab('budget');
                            setStatusFilter('all');
                        },
                    },
                    ...(activeEvent
                        ? [
                              {
                                  label: activeEvent.title,
                                  to: `/events?event=${activeEvent.id}&tab=budget`,
                                  onClick: () => {
                                      setTab('budget');
                                      setStatusFilter('all');
                                  },
                              },
                              {
                                  label: tab === 'guests' ? 'Guests & RSVP' : tab === 'tasks' ? 'Checklist' : 'Budget & Vendors',
                              },
                          ]
                        : []),
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Event Planner</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Track vendors, phone numbers, token advances, itemized price breakdowns, RSVPs & checklists.
                    </p>
                </div>
                <Button
                    pill
                    size="sm"
                    onClick={() => {
                        setEditingEvent(false);
                        setShowCreate(true);
                    }}
                >
                    <Plus className="w-3.5 h-3.5" />
                    New Event
                </Button>
            </div>

            {/* Template Strip */}
            <div className="flex gap-2.5 overflow-x-auto pb-1">
                {templates.map((t) => (
                    <button
                        key={t.type}
                        type="button"
                        onClick={() => startFromTemplate(t.type)}
                        className="shrink-0 px-3.5 py-2.5 rounded-2xl bg-field border border-line hover:border-teal-500/40 hover:bg-hover transition-colors text-left cursor-pointer"
                    >
                        <p className="text-xs font-bold text-t1 whitespace-nowrap">
                            <span className="mr-1.5">{t.emoji || '🎉'}</span>
                            {t.label}
                        </p>
                        <p className="text-[10px] text-t3 mt-0.5">Starts at {fmtMoney(t.defaultBudget ?? t.defaultBudgetTotal ?? 0)}</p>
                    </button>
                ))}
            </div>

            {events.length === 0 ? (
                <Card className="p-10 text-center space-y-3">
                    <PartyPopper className="w-8 h-8 text-teal-500 mx-auto" />
                    <h2 className="text-base font-bold text-t1">Start your first event plan</h2>
                    <p className="text-xs text-t2 max-w-sm mx-auto">Pick any occasion template above to auto-populate budgets, vendor slots & checklists.</p>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Events Sidebar */}
                    <div className="lg:col-span-4 space-y-3">
                        {events.map((ev) => {
                            const active = ev.id === activeEventId;
                            const tpl = templates.find((t) => t.type === ev.type);
                            const pct = ev.summary?.totalPlanned > 0 ? Math.min(100, (ev.summary.totalActual / ev.summary.totalPlanned) * 100) : 0;
                            return (
                                <button
                                    key={ev.id}
                                    type="button"
                                    onClick={() => selectEvent(ev.id)}
                                    className={cn(
                                        'w-full text-left p-4 rounded-2xl border transition-all space-y-2 cursor-pointer',
                                        active ? 'liquid-card border-teal-500/50 shadow-sm' : 'bg-field border-line hover:bg-hover',
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <p className="text-sm font-bold text-t1 truncate">
                                            <span className="mr-1.5">{tpl?.emoji || '🎉'}</span>
                                            {ev.title}
                                        </p>
                                    </div>
                                    <p className="text-[11px] text-t3 flex items-center gap-2">
                                        <span>{ev.eventDate}</span>
                                        <span>·</span>
                                        <span>{ev.summary?.confirmedGuests ?? 0} RSVPs</span>
                                    </p>
                                    <LiquidProgress value={pct} height="h-1.5" />
                                </button>
                            );
                        })}
                    </div>

                    {/* Event Detail */}
                    {activeEvent && (
                        <div className="lg:col-span-8 space-y-4">
                            <Card className="p-5 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-lg font-bold font-display text-t1">{activeEvent.title}</h2>
                                            {countdown && (
                                                <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-500 text-[10px] font-semibold">
                                                    {countdown}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-t2 mt-1">
                                            <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-teal-500" /> {activeEvent.eventDate}</span>
                                            {activeEvent.location && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-blue-500" /> {activeEvent.location}</span>}
                                            <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-violet-500" /> {activeEvent.summary?.confirmedGuests ?? 0}/{activeEvent.guestTarget} confirmed</span>
                                        </div>
                                        {activeEvent.description && <p className="text-xs text-t3 mt-1.5">{activeEvent.description}</p>}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button pill variant="outline" size="sm" onClick={openEditEvent}>
                                            <Pencil className="w-3.5 h-3.5" />
                                            Edit Event
                                        </Button>
                                        <Button pill variant="outline" size="sm" onClick={handleSyncSplitwise}>
                                            <ArrowLeftRight className="w-3.5 h-3.5" />
                                            Sync to Splitwise
                                        </Button>
                                        <Button pill variant="outline" size="sm" onClick={() => setShowShare(true)}>
                                            <Share2 className="w-3.5 h-3.5" />
                                            Share Plan
                                        </Button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteEvent(activeEvent.id)}
                                            aria-label={`Delete event ${activeEvent.title}`}
                                            className="h-8 w-8 rounded-full border border-line hover:bg-rose-500/15 text-t3 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                            title="Delete event"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-line text-xs">
                                    <div>
                                        <p className="text-t3">Planned</p>
                                        <p className="text-base font-bold text-t1 tabular-nums">{fmtMoney(activeEvent.summary?.totalPlanned ?? 0, activeEvent.currency)}</p>
                                    </div>
                                    <div>
                                        <p className="text-t3">Token / Advance</p>
                                        <p className="text-base font-bold text-amber-500 tabular-nums">{fmtMoney(activeEvent.summary?.totalAdvance ?? 0, activeEvent.currency)}</p>
                                    </div>
                                    <div>
                                        <p className="text-t3">Actual Spent</p>
                                        <p className="text-base font-bold text-teal-500 tabular-nums">{fmtMoney(activeEvent.summary?.totalActual ?? 0, activeEvent.currency)}</p>
                                    </div>
                                    <div>
                                        <p className="text-t3">Balance Due</p>
                                        <p className="text-base font-bold text-rose-500 tabular-nums">{fmtMoney(activeEvent.summary?.balanceDue ?? 0, activeEvent.currency)}</p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-1.5 border-t border-line pt-3">
                                    {[
                                        { id: 'budget', label: `Budget & Vendors (${activeEvent.budgetItems.length})` },
                                        { id: 'guests', label: `Guests & RSVP (${activeEvent.guests.length})` },
                                        { id: 'tasks', label: `Checklist (${activeEvent.summary?.completedTasks ?? 0}/${activeEvent.summary?.totalTasks ?? 0})` },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => selectTab(t.id)}
                                            className={cn(
                                                'px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer',
                                                tab === t.id ? 'bg-teal-500/15 text-teal-500' : 'text-t2 hover:text-t1 hover:bg-hover',
                                            )}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            </Card>

                            {tab === 'budget' && (
                                <Card className="p-5 space-y-4">
                                    <form onSubmit={handleAddBudget} className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                                        <input
                                            type="text"
                                            placeholder="Category"
                                            value={budgetForm.category}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, category: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="text"
                                            required
                                            placeholder="Spending item title"
                                            value={budgetForm.title}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, title: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="text"
                                            placeholder="Vendor (optional)"
                                            value={budgetForm.vendorName}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, vendorName: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="Planned"
                                            value={budgetForm.plannedAmount}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, plannedAmount: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <Button pill type="submit" size="sm">Add Item</Button>
                                    </form>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {[
                                            { id: 'all', label: 'All' },
                                            { id: 'planned', label: 'Planned' },
                                            { id: 'booked', label: 'Booked' },
                                            { id: 'deposit_paid', label: 'Token Paid' },
                                            { id: 'paid', label: 'Paid' },
                                        ].map((f) => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setStatusFilter(f.id)}
                                                className={cn(
                                                    'px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors',
                                                    statusFilter === f.id
                                                        ? 'bg-teal-500/15 border-teal-500/40 text-teal-500'
                                                        : 'bg-field border-line text-t2 hover:text-t1',
                                                )}
                                            >
                                                {f.label}
                                            </button>
                                        ))}
                                        <span className="ml-auto text-[11px] text-t3">Click any item to expand vendor, token & price breakdown</span>
                                    </div>

                                    <div className="space-y-2.5">
                                        {filteredBudgetItems.length === 0 ? (
                                            <p className="text-xs text-t3 text-center py-6">No spending items match this filter.</p>
                                        ) : (
                                            filteredBudgetItems.map((b, idx) => (
                                                <BudgetItemCard
                                                    key={b.id}
                                                    item={b}
                                                    currency={activeEvent.currency}
                                                    defaultOpen={idx === 0 && (b.advanceAmount > 0 || (b.lineItems?.length || 0) > 0)}
                                                    onSave={handleUpdateBudgetItem}
                                                    onDelete={handleDeleteBudgetItem}
                                                />
                                            ))
                                        )}
                                    </div>
                                </Card>
                            )}

                            {tab === 'guests' && (
                                <Card className="p-5 space-y-4">
                                    <form onSubmit={handleAddGuest} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                                        <input
                                            type="text"
                                            required
                                            placeholder="Guest / family name"
                                            value={guestForm.name}
                                            onChange={(e) => setGuestForm({ ...guestForm, name: e.target.value })}
                                            className="sm:col-span-2 px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="tel"
                                            placeholder="Phone (optional)"
                                            value={guestForm.phone}
                                            onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <select
                                            aria-label="Guest group tag"
                                            value={guestForm.groupTag}
                                            onChange={(e) => setGuestForm({ ...guestForm, groupTag: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        >
                                            <option value="Family">Family</option>
                                            <option value="Friends">Friends</option>
                                            <option value="Bride Side">Bride Side</option>
                                            <option value="Groom Side">Groom Side</option>
                                            <option value="Office">Office</option>
                                            <option value="VIP">VIP</option>
                                        </select>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="+Ones"
                                            aria-label="Plus ones"
                                            value={guestForm.plusOnes}
                                            onChange={(e) => setGuestForm({ ...guestForm, plusOnes: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <Button pill type="submit" size="sm">Invite</Button>
                                    </form>
                                    <div className="divide-y divide-[var(--border-subtle)]">
                                        {activeEvent.guests.map((g) => (
                                            <div key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                                                <div>
                                                    <p className="font-semibold text-t1">{g.name}{g.plusOnes > 0 ? ` (+${g.plusOnes})` : ''}</p>
                                                    <p className="text-[11px] text-t3">{g.groupTag}{g.phone ? ` · ${g.phone}` : ''}</p>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <select
                                                        aria-label={`RSVP status for ${g.name}`}
                                                        value={g.rsvpStatus}
                                                        onChange={(e) => handleRsvp(g.id, e.target.value)}
                                                        className={cn('px-2 py-1 rounded-lg text-[11px] font-semibold border border-line', RSVP_BADGE[g.rsvpStatus] || 'bg-field text-t2')}
                                                    >
                                                        <option value="invited">Invited</option>
                                                        <option value="confirmed">Confirmed</option>
                                                        <option value="maybe">Maybe</option>
                                                        <option value="declined">Declined</option>
                                                    </select>
                                                    <button
                                                        type="button"
                                                        onClick={() => api.events.deleteGuest(activeEvent.id, g.id).then(loadAll)}
                                                        aria-label={`Remove guest ${g.name}`}
                                                        className="text-t3 hover:text-rose-500 cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            )}

                            {tab === 'tasks' && (
                                <Card className="p-5 space-y-4">
                                    <form onSubmit={handleAddTask} className="flex gap-2">
                                        <input
                                            type="text"
                                            required
                                            placeholder="Add checklist task..."
                                            value={taskTitle}
                                            onChange={(e) => setTaskTitle(e.target.value)}
                                            className="flex-1 px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <Button pill type="submit" size="sm">Add Task</Button>
                                    </form>
                                    <div className="divide-y divide-[var(--border-subtle)]">
                                        {activeEvent.tasks.map((t) => (
                                            <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                                <button
                                                    type="button"
                                                    onClick={() => handleToggleTask(t.id, !t.completed)}
                                                    className="flex items-center gap-2 text-left flex-1 cursor-pointer"
                                                >
                                                    {t.completed ? (
                                                        <CheckSquare className="w-4 h-4 text-emerald-500 shrink-0" />
                                                    ) : (
                                                        <Square className="w-4 h-4 text-t3 shrink-0" />
                                                    )}
                                                    <span className={cn('text-t1', t.completed && 'line-through text-t3')}>{t.title}</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => api.events.deleteTask(activeEvent.id, t.id).then(loadAll)}
                                                    aria-label={`Delete task ${t.title}`}
                                                    className="text-t3 hover:text-rose-500 cursor-pointer"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </Card>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Create / Edit Event Modal (portaled cleanly to document.body) */}
            {showCreate &&
                createPortal(
                    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                        <form
                            onSubmit={handleSubmitEvent}
                            role="dialog"
                            aria-modal="true"
                            aria-label={editingEvent ? 'Edit Event Plan' : 'Create Event Plan'}
                            className="w-full max-w-md rounded-3xl liquid-panel border border-line p-6 space-y-3.5"
                        >
                            <div className="flex items-center justify-between">
                                <h3 className="text-base font-bold text-t1">{editingEvent ? 'Edit Event Plan' : 'Create Event Plan'}</h3>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setShowCreate(false);
                                        setEditingEvent(false);
                                    }}
                                    aria-label="Close"
                                    className="text-t3 hover:text-t1 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <input
                                type="text"
                                required
                                placeholder="Event title (e.g., Diwali Puja, Dad's 60th)"
                                value={newEvent.title}
                                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                                className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                            />
                            <div className="grid grid-cols-2 gap-2">
                                <select
                                    value={newEvent.type}
                                    onChange={(e) => setNewEvent({ ...newEvent, type: e.target.value })}
                                    className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                >
                                    {templates.map((t) => (
                                        <option key={t.type} value={t.type}>{t.emoji || '🎉'} {t.label}</option>
                                    ))}
                                </select>
                                {editingEvent && (
                                    <select
                                        value={newEvent.status}
                                        onChange={(e) => setNewEvent({ ...newEvent, status: e.target.value })}
                                        className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                    >
                                        <option value="planning">Planning</option>
                                        <option value="active">Active</option>
                                        <option value="completed">Completed</option>
                                        <option value="cancelled">Cancelled</option>
                                    </select>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="date"
                                    required
                                    value={newEvent.eventDate}
                                    onChange={(e) => setNewEvent({ ...newEvent, eventDate: e.target.value })}
                                    className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                />
                                <input
                                    type="text"
                                    placeholder="Location / Venue"
                                    value={newEvent.location}
                                    onChange={(e) => setNewEvent({ ...newEvent, location: e.target.value })}
                                    className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    type="number"
                                    placeholder="Budget total"
                                    value={newEvent.budgetTotal}
                                    onChange={(e) => setNewEvent({ ...newEvent, budgetTotal: e.target.value })}
                                    className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                />
                                <input
                                    type="number"
                                    placeholder="Guest target"
                                    value={newEvent.guestTarget}
                                    onChange={(e) => setNewEvent({ ...newEvent, guestTarget: e.target.value })}
                                    className="px-3 py-2.5 rounded-xl bg-field border border-line text-xs text-t1"
                                />
                            </div>
                            <textarea
                                rows={2}
                                placeholder="Event description or notes..."
                                value={newEvent.description}
                                onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                                className="w-full px-3.5 py-2 rounded-xl bg-field border border-line text-xs text-t1 resize-none"
                            />
                            {!editingEvent && (
                                <label className="flex items-center gap-2 text-xs text-t2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={newEvent.applyTemplate}
                                        onChange={(e) => setNewEvent({ ...newEvent, applyTemplate: e.target.checked })}
                                    />
                                    Auto-populate recommended budget items & checklist
                                </label>
                            )}
                            <Button pill type="submit" size="md" className="w-full justify-center">
                                {editingEvent ? 'Save Event Changes' : 'Create Event'}
                            </Button>
                        </form>
                    </div>,
                    document.body,
                )}

            <ShareReportModal
                open={showShare}
                onClose={() => setShowShare(false)}
                reportType="event_plan"
                title={activeEvent ? `${activeEvent.title} — Event Plan` : 'Event Plan'}
                subtitle={activeEvent ? `${activeEvent.eventDate}${activeEvent.location ? ` · ${activeEvent.location}` : ''}` : ''}
                payload={activeEvent || {}}
                excelRows={excelRows}
                excelSheetName="Event Budget"
            />
        </div>
    );
};

export default EventPlanner;
