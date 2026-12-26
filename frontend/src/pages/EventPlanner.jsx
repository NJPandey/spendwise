import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
    X,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import LiquidProgress from '../components/ui/LiquidProgress';
import ShareReportModal from '../components/ShareReportModal';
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

const EventPlanner = () => {
    const navigate = useNavigate();
    const { notify, settings, dataVersion } = useApp();
    const [searchParams, setSearchParams] = useSearchParams();
    const [templates, setTemplates] = useState([]);
    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeEventId, setActiveEventId] = useState(searchParams.get('event') || null);
    const [tab, setTab] = useState('budget');

    const [showCreate, setShowCreate] = useState(false);
    const [showShare, setShowShare] = useState(false);
    const [newEvent, setNewEvent] = useState({
        title: '',
        type: 'wedding',
        eventDate: getTodayKey(),
        location: '',
        budgetTotal: '',
        guestTarget: '',
        applyTemplate: true,
    });

    const [budgetForm, setBudgetForm] = useState({ category: 'Venue', title: '', plannedAmount: '', actualAmount: '', vendorName: '' });
    const [guestForm, setGuestForm] = useState({ name: '', groupTag: 'Family', plusOnes: 0 });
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

    const activeEvent = useMemo(() => events.find((e) => e.id === activeEventId) || null, [events, activeEventId]);

    const selectEvent = (id) => {
        setActiveEventId(id);
        setSearchParams({ event: id }, { replace: true });
    };

    const startFromTemplate = (type) => {
        const tpl = templates.find((t) => t.type === type);
        setNewEvent({
            title: '',
            type,
            eventDate: getTodayKey(),
            location: '',
            budgetTotal: tpl ? String(tpl.defaultBudget ?? tpl.defaultBudgetTotal ?? '') : '',
            guestTarget: tpl ? String(tpl.defaultGuests ?? tpl.defaultGuestTarget ?? '') : '',
            applyTemplate: true,
        });
        setShowCreate(true);
    };

    const handleCreateEvent = async (e) => {
        e.preventDefault();
        if (!newEvent.title.trim()) return;
        try {
            const res = await api.events.create({
                title: newEvent.title.trim(),
                type: newEvent.type,
                eventDate: newEvent.eventDate,
                location: newEvent.location.trim(),
                budgetTotal: newEvent.budgetTotal ? Number(newEvent.budgetTotal) : undefined,
                guestTarget: newEvent.guestTarget ? Number(newEvent.guestTarget) : undefined,
                currency: settings.currency || 'INR',
                applyTemplate: newEvent.applyTemplate,
            });
            setShowCreate(false);
            await loadAll();
            selectEvent(res.data.id);
            notify('Event plan created from template', 'success');
        } catch (err) {
            notify(err.message || 'Failed to create event', 'error');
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
                category: budgetForm.category,
                title: budgetForm.title.trim(),
                plannedAmount: Number(budgetForm.plannedAmount || 0),
                actualAmount: Number(budgetForm.actualAmount || 0),
                vendorName: budgetForm.vendorName.trim(),
            });
            setBudgetForm({ category: 'Venue', title: '', plannedAmount: '', actualAmount: '', vendorName: '' });
            await loadAll();
        } catch (err) {
            notify(err.message || 'Failed to add budget item', 'error');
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
                rsvpStatus: 'invited',
            });
            setGuestForm({ name: '', groupTag: 'Family', plusOnes: 0 });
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
            Planned: b.plannedAmount,
            Actual: b.actualAmount,
            Status: b.status,
        }));
    }, [activeEvent]);

    if (loading) {
        return <div className="py-24 text-center text-xs text-t3">Loading Event Planner...</div>;
    }

    return (
        <div className="space-y-6 animate-fade-up">
            <Breadcrumbs items={[{ label: 'Overview', to: '/' }, { label: 'Event Planner' }]} />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Event Planner</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Plan weddings, birthdays, pujas, kitty parties & ceremonies with budgets, RSVPs, checklists & Splitwise sync.
                    </p>
                </div>
                <Button pill size="sm" onClick={() => setShowCreate(true)}>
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
                            <span className="mr-1.5">{t.emoji}</span>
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
                                        <h2 className="text-lg font-bold font-display text-t1">{activeEvent.title}</h2>
                                        <div className="flex flex-wrap items-center gap-3 text-xs text-t2 mt-1">
                                            <span className="flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-teal-500" /> {activeEvent.eventDate}</span>
                                            {activeEvent.location && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-blue-500" /> {activeEvent.location}</span>}
                                            <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5 text-violet-500" /> {activeEvent.summary?.confirmedGuests ?? 0}/{activeEvent.guestTarget} confirmed</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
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
                                            className="h-8 w-8 rounded-full border border-line hover:bg-rose-500/15 text-t3 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                            title="Delete event"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-3 pt-3 border-t border-line text-xs">
                                    <div>
                                        <p className="text-t3">Planned</p>
                                        <p className="text-base font-bold text-t1 tabular-nums">{fmtMoney(activeEvent.summary?.totalPlanned ?? 0, activeEvent.currency)}</p>
                                    </div>
                                    <div>
                                        <p className="text-t3">Actual Spent</p>
                                        <p className="text-base font-bold text-teal-500 tabular-nums">{fmtMoney(activeEvent.summary?.totalActual ?? 0, activeEvent.currency)}</p>
                                    </div>
                                    <div>
                                        <p className="text-t3">Checklist</p>
                                        <p className="text-base font-bold text-t1 tabular-nums">{activeEvent.summary?.completedTasks ?? 0}/{activeEvent.summary?.totalTasks ?? 0}</p>
                                    </div>
                                </div>

                                <div className="flex gap-1.5 border-t border-line pt-3">
                                    {[
                                        { id: 'budget', label: 'Budget & Vendors' },
                                        { id: 'guests', label: 'Guests & RSVP' },
                                        { id: 'tasks', label: 'Checklist' },
                                    ].map((t) => (
                                        <button
                                            key={t.id}
                                            type="button"
                                            onClick={() => setTab(t.id)}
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
                                            placeholder="Item title"
                                            value={budgetForm.title}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, title: e.target.value })}
                                            className="sm:col-span-2 px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="number"
                                            placeholder="Planned"
                                            value={budgetForm.plannedAmount}
                                            onChange={(e) => setBudgetForm({ ...budgetForm, plannedAmount: e.target.value })}
                                            className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <Button pill type="submit" size="sm">Add</Button>
                                    </form>
                                    <div className="divide-y divide-[var(--border-subtle)]">
                                        {activeEvent.budgetItems.map((b) => (
                                            <div key={b.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-t1 truncate">{b.title}</p>
                                                    <p className="text-[11px] text-t3">{b.category}{b.vendorName ? ` · ${b.vendorName}` : ''} · {b.status.replace('_', ' ')}</p>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="font-bold text-t1 tabular-nums">{fmtMoney(b.actualAmount, activeEvent.currency)} / {fmtMoney(b.plannedAmount, activeEvent.currency)}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => api.events.deleteBudgetItem(activeEvent.id, b.id).then(loadAll)}
                                                        aria-label={`Delete budget item ${b.title}`}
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

                            {tab === 'guests' && (
                                <Card className="p-5 space-y-4">
                                    <form onSubmit={handleAddGuest} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                        <input
                                            type="text"
                                            required
                                            placeholder="Guest / family name"
                                            value={guestForm.name}
                                            onChange={(e) => setGuestForm({ ...guestForm, name: e.target.value })}
                                            className="sm:col-span-2 px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="+Ones"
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
                                                    <p className="text-[11px] text-t3">{g.groupTag}</p>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <select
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

            {/* Create Event Modal */}
            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <form onSubmit={handleCreateEvent} className="w-full max-w-md rounded-3xl liquid-panel border border-line p-6 space-y-3.5">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Create Event Plan</h3>
                            <button type="button" onClick={() => setShowCreate(false)} className="text-t3 hover:text-t1 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Event title (e.g., Diwali Puja, Dad's 60th)"
                            value={newEvent.title}
                            onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        />
                        <select
                            value={newEvent.type}
                            onChange={(e) => setNewEvent({ ...newEvent, type: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        >
                            {templates.map((t) => (
                                <option key={t.type} value={t.type}>{t.emoji} {t.label}</option>
                            ))}
                        </select>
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
                        <label className="flex items-center gap-2 text-xs text-t2 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={newEvent.applyTemplate}
                                onChange={(e) => setNewEvent({ ...newEvent, applyTemplate: e.target.checked })}
                            />
                            Auto-populate recommended budget items & checklist
                        </label>
                        <Button pill type="submit" size="md" className="w-full justify-center">Create Event</Button>
                    </form>
                </div>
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
