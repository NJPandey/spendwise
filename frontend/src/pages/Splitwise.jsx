import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Users,
    Plus,
    Trash2,
    CheckCircle2,
    AlertTriangle,
    ArrowRight,
    Share2,
    Calculator,
    X,
    HandCoins,
    UserPlus,
} from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import ShareReportModal from '../components/ShareReportModal';
import { useApp } from '../contexts/useApp';
import { api } from '../api/client';
import { getTodayKey } from '../utils/format';
import { cn } from '../utils/cn';

const GROUP_TYPES = [
    { value: 'trip', label: 'Trip', emoji: '✈️' },
    { value: 'room', label: 'Roommates', emoji: '🏠' },
    { value: 'event', label: 'Event', emoji: '🎉' },
    { value: 'family', label: 'Family', emoji: '👨‍👩‍👧' },
    { value: 'office', label: 'Office', emoji: '💼' },
    { value: 'other', label: 'Other', emoji: '🤝' },
];

const SPLIT_METHODS = [
    { value: 'equal', label: 'Equal' },
    { value: 'exact', label: 'Exact' },
    { value: 'percent', label: 'Percent %' },
    { value: 'shares', label: 'Shares' },
];

const fmtMoney = (n, currency = 'INR') =>
    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(Number(n) || 0));

const Splitwise = () => {
    const { notify, settings, dataVersion } = useApp();
    const [searchParams, setSearchParams] = useSearchParams();
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeGroupId, setActiveGroupId] = useState(searchParams.get('group') || null);

    // Multi-group / multi-event settlement calculator state
    const [showMultiSettle, setShowMultiSettle] = useState(false);
    const [selectedGroupIds, setSelectedGroupIds] = useState([]);
    const [selectedExpenseIds, setSelectedExpenseIds] = useState([]);
    const [preview, setPreview] = useState(null);

    // Modals
    const [showCreateGroup, setShowCreateGroup] = useState(false);
    const [showAddExpense, setShowAddExpense] = useState(false);
    const [showSettleModal, setShowSettleModal] = useState(false);
    const [showShareModal, setShowShareModal] = useState(false);
    const [shareScope, setShareScope] = useState('group');
    const [showAddMember, setShowAddMember] = useState(false);
    const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState(null);
    const [confirmDeleteExpId, setConfirmDeleteExpId] = useState(null);
    const [disputeTarget, setDisputeTarget] = useState(null);
    const [disputeNote, setDisputeNote] = useState('');

    // Forms
    const [newGroup, setNewGroup] = useState({
        name: '',
        type: 'trip',
        description: '',
        members: [{ name: '', email: '' }],
    });
    const [newMember, setNewMember] = useState({ name: '', email: '' });
    const [newExp, setNewExp] = useState({
        title: '',
        amount: '',
        paidByMemberId: '',
        splitMethod: 'equal',
        date: getTodayKey(),
        notes: '',
        allocations: {},
    });
    const [settleForm, setSettleForm] = useState({
        fromMemberId: '',
        toMemberId: '',
        amount: '',
        method: 'upi',
        notes: '',
    });

    const loadGroups = useCallback(async () => {
        try {
            const res = await api.splits.listGroups();
            const list = res.data || [];
            setGroups(list);
            setActiveGroupId((prev) => {
                if (prev && list.some((g) => g.id === prev)) return prev;
                return list[0]?.id || null;
            });
        } catch (err) {
            notify(err.message || 'Failed to load split groups', 'error');
        } finally {
            setLoading(false);
        }
    }, [notify]);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadGroups();
        });
        return () => {
            cancelled = true;
        };
    }, [loadGroups, dataVersion]);

    const activeGroup = useMemo(() => groups.find((g) => g.id === activeGroupId) || null, [groups, activeGroupId]);

    const selectGroup = (id) => {
        setActiveGroupId(id);
        setShowMultiSettle(false);
        setSearchParams({ group: id });
    };

    useEffect(() => {
        const qp = searchParams.get('group');
        if (qp && groups.some((g) => g.id === qp)) {
            Promise.resolve().then(() => setActiveGroupId(qp));
        }
    }, [searchParams, groups]);

    useEffect(() => {
        if (!showCreateGroup && !showAddExpense && !showSettleModal && !showAddMember) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setShowCreateGroup(false);
                setShowAddExpense(false);
                setShowSettleModal(false);
                setShowAddMember(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [showCreateGroup, showAddExpense, showSettleModal, showAddMember]);

    const runMultiPreview = async () => {
        if (!selectedGroupIds.length) {
            notify('Select at least one group or event to calculate settlement', 'info');
            return;
        }
        try {
            const res = await api.splits.settlePreview(selectedGroupIds, selectedExpenseIds.length ? selectedExpenseIds : undefined);
            setPreview(res.data);
        } catch (err) {
            notify(err.message || 'Could not compute settlement', 'error');
        }
    };

    const toggleGroupSelection = (id) => {
        setSelectedGroupIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleExpenseSelection = (id) => {
        setSelectedExpenseIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const handleCreateGroup = async (e) => {
        e.preventDefault();
        if (!newGroup.name.trim()) return;
        try {
            const cleanMembers = newGroup.members.filter((m) => m.name.trim());
            const res = await api.splits.createGroup({
                name: newGroup.name.trim(),
                type: newGroup.type,
                currency: settings.currency || 'INR',
                description: newGroup.description.trim(),
                members: cleanMembers,
            });
            setShowCreateGroup(false);
            setNewGroup({ name: '', type: 'trip', description: '', members: [{ name: '', email: '' }] });
            await loadGroups();
            selectGroup(res.data.id);
            notify('Split group created & members notified', 'success');
        } catch (err) {
            notify(err.message || 'Failed to create group', 'error');
        }
    };

    const handleDeleteGroup = async (id) => {
        try {
            await api.splits.deleteGroup(id);
            setConfirmDeleteGroupId(null);
            notify('Split group deleted', 'success');
            await loadGroups();
        } catch (err) {
            notify(err.message || 'Failed to delete group', 'error');
        }
    };

    const handleAddMember = async (e) => {
        e.preventDefault();
        if (!activeGroup || !newMember.name.trim()) return;
        try {
            await api.splits.addMember(activeGroup.id, newMember);
            setNewMember({ name: '', email: '' });
            setShowAddMember(false);
            await loadGroups();
            notify('Member added & synced', 'success');
        } catch (err) {
            notify(err.message || 'Failed to add member', 'error');
        }
    };

    const openAddExpenseModal = () => {
        if (!activeGroup) return;
        const allocs = {};
        for (const m of activeGroup.members) {
            allocs[m.id] = { included: true, value: '' };
        }
        setNewExp({
            title: '',
            amount: '',
            paidByMemberId: activeGroup.members[0]?.id || '',
            splitMethod: 'equal',
            date: getTodayKey(),
            notes: '',
            allocations: allocs,
        });
        setShowAddExpense(true);
    };

    const handleAddExpense = async (e) => {
        e.preventDefault();
        if (!activeGroup) return;
        const amt = Number(newExp.amount);
        if (!newExp.title.trim() || !(amt > 0)) {
            notify('Please enter a title and an amount greater than 0', 'error');
            return;
        }
        const includedMembers = activeGroup.members.filter((m) => newExp.allocations[m.id]?.included !== false);
        if (includedMembers.length === 0) {
            notify('Select at least one member to split with', 'error');
            return;
        }
        const allocations = includedMembers.map((m) => ({
            memberId: m.id,
            value: newExp.splitMethod === 'equal' ? undefined : Number(newExp.allocations[m.id]?.value || 0),
        }));
        if (newExp.splitMethod === 'exact') {
            const sum = allocations.reduce((s, a) => s + (a.value || 0), 0);
            if (Math.abs(sum - amt) > 0.05) {
                notify(`Exact split total (${sum.toFixed(2)}) must equal ${amt.toFixed(2)}`, 'error');
                return;
            }
        }
        if (newExp.splitMethod === 'percent') {
            const sum = allocations.reduce((s, a) => s + (a.value || 0), 0);
            if (Math.abs(sum - 100) > 0.05) {
                notify(`Percent split total (${sum.toFixed(1)}%) must equal 100%`, 'error');
                return;
            }
        }
        try {
            await api.splits.addExpense(activeGroup.id, {
                title: newExp.title.trim(),
                amount: amt,
                paidByMemberId: newExp.paidByMemberId,
                splitMethod: newExp.splitMethod,
                date: newExp.date,
                notes: newExp.notes.trim(),
                allocations,
            });
            setShowAddExpense(false);
            await loadGroups();
            notify('Expense added & broadcast to members', 'success');
        } catch (err) {
            notify(err.message || 'Failed to add expense', 'error');
        }
    };

    const handleVerify = async (expId, shareId, status, note = '') => {
        try {
            await api.splits.verifyShare(expId, shareId, { status, note });
            setDisputeTarget(null);
            setDisputeNote('');
            await loadGroups();
            notify(status === 'verified' ? 'Share verified & broadcast' : 'Dispute raised & notified', status === 'verified' ? 'success' : 'info');
        } catch (err) {
            notify(err.message || 'Could not update share status', 'error');
        }
    };

    const handleDeleteExpense = async (expId) => {
        if (!activeGroup) return;
        try {
            await api.splits.deleteExpense(activeGroup.id, expId);
            setConfirmDeleteExpId(null);
            await loadGroups();
            notify('Expense removed', 'success');
        } catch (err) {
            notify(err.message || 'Failed to remove expense', 'error');
        }
    };

    const openSettle = (transfer = null) => {
        if (!activeGroup) return;
        const fromM = transfer ? activeGroup.members.find((m) => m.name === transfer.fromName) : activeGroup.members[0];
        const toM = transfer ? activeGroup.members.find((m) => m.name === transfer.toName) : activeGroup.members[1];
        setSettleForm({
            fromMemberId: fromM?.id || '',
            toMemberId: toM?.id || '',
            amount: transfer ? String(transfer.amount) : '',
            method: 'upi',
            notes: '',
        });
        setShowSettleModal(true);
    };

    const handleRecordSettlement = async (e) => {
        e.preventDefault();
        if (!activeGroup) return;
        try {
            await api.splits.recordSettlement(activeGroup.id, {
                fromMemberId: settleForm.fromMemberId,
                toMemberId: settleForm.toMemberId,
                amount: Number(settleForm.amount),
                method: settleForm.method,
                notes: settleForm.notes.trim(),
            });
            setShowSettleModal(false);
            await loadGroups();
            notify('Settlement recorded & notified', 'success');
        } catch (err) {
            notify(err.message || 'Failed to record settlement', 'error');
        }
    };

    const sharePayload = useMemo(() => {
        if (shareScope === 'multi' && preview) {
            return {
                currency: settings.currency || 'INR',
                totalIncluded: preview.totalIncluded,
                expenseCount: preview.expenseCount,
                balances: preview.balances,
                transfers: preview.transfers,
            };
        }
        if (!activeGroup) return {};
        return {
            currency: activeGroup.currency,
            totalSpent: activeGroup.totalSpent,
            expenseCount: activeGroup.expenses.length,
            balances: activeGroup.balances,
            transfers: activeGroup.transfers,
        };
    }, [shareScope, preview, activeGroup, settings.currency]);

    const excelRows = useMemo(() => {
        if (!activeGroup) return [];
        return activeGroup.expenses.map((e) => ({
            Date: e.date,
            Title: e.title,
            Amount: e.amount,
            PaidBy: e.paidByName,
            SplitMethod: e.splitMethod,
            Verified: `${e.verifiedCount}/${e.shares.length}`,
            Notes: e.notes || '',
        }));
    }, [activeGroup]);

    if (loading) {
        return <div className="py-24 text-center text-xs text-t3">Loading Splitwise groups...</div>;
    }

    return (
        <div className="space-y-6 animate-fade-up">
            <Breadcrumbs
                items={[
                    { label: 'Overview', to: '/' },
                    {
                        label: 'Splitwise',
                        to: '/splits',
                        onClick: () => setShowMultiSettle(false),
                    },
                    ...(showMultiSettle
                        ? [{ label: 'Multi-Event Settle' }]
                        : activeGroup
                          ? [{ label: activeGroup.name }]
                          : []),
                ]}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold font-display text-t1">Splitwise</h1>
                    <p className="text-xs sm:text-sm text-t2 mt-0.5">
                        Split trips, rooms & celebrations with live member verification & multi-event settlement.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button
                        pill
                        variant={showMultiSettle ? 'primary' : 'outline'}
                        size="sm"
                        onClick={() => {
                            setShowMultiSettle((v) => !v);
                            if (!selectedGroupIds.length) setSelectedGroupIds(groups.map((g) => g.id));
                        }}
                    >
                        <Calculator className="w-3.5 h-3.5" />
                        Multi-Event Settle
                    </Button>
                    <Button pill size="sm" onClick={() => setShowCreateGroup(true)}>
                        <Plus className="w-3.5 h-3.5" />
                        New Group
                    </Button>
                </div>
            </div>

            {showMultiSettle && (
                <Card className="p-5 border-teal-500/30 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-bold text-t1">Multi-Event Settlement Calculator</h2>
                            <p className="text-xs text-t3">Select one or more groups/events (and optionally specific expenses) to minimize cash transfers across all friends.</p>
                        </div>
                        <Button pill size="sm" onClick={runMultiPreview}>
                            Calculate Net Settle
                        </Button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {groups.map((g) => {
                            const checked = selectedGroupIds.includes(g.id);
                            return (
                                <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => toggleGroupSelection(g.id)}
                                    className={cn(
                                        'px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer',
                                        checked
                                            ? 'bg-teal-500/15 border-teal-500/40 text-teal-500'
                                            : 'bg-field border-line text-t2 hover:text-t1',
                                    )}
                                >
                                    {checked ? '✓ ' : ''}{g.name}
                                </button>
                            );
                        })}
                    </div>

                    {selectedGroupIds.length > 0 && (
                        <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pt-2 border-t border-line">
                            <span className="w-full text-[11px] text-t3">Optional: pick specific expenses only (leave empty for full group totals)</span>
                            {groups
                                .filter((g) => selectedGroupIds.includes(g.id))
                                .flatMap((g) => g.expenses.map((e) => ({ ...e, groupName: g.name })))
                                .map((e) => {
                                    const picked = selectedExpenseIds.includes(e.id);
                                    return (
                                        <button
                                            key={e.id}
                                            type="button"
                                            onClick={() => toggleExpenseSelection(e.id)}
                                            className={cn(
                                                'px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer',
                                                picked ? 'bg-blue-500/15 border-blue-500/40 text-blue-500 font-semibold' : 'bg-field border-line text-t2',
                                            )}
                                        >
                                            {e.title} ({fmtMoney(e.amount)})
                                        </button>
                                    );
                                })}
                        </div>
                    )}

                    {preview && (
                        <div className="pt-3 border-t border-line space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="text-t2">
                                    Included <strong>{preview.expenseCount}</strong> expenses totaling <strong>{fmtMoney(preview.totalIncluded)}</strong>
                                </span>
                                <Button
                                    pill
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setShareScope('multi');
                                        setShowShareModal(true);
                                    }}
                                >
                                    <Share2 className="w-3.5 h-3.5" />
                                    Share Result
                                </Button>
                            </div>
                            {preview.transfers.length === 0 ? (
                                <p className="text-xs text-emerald-500 font-medium">Everyone across selected events is completely settled up!</p>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {preview.transfers.map((t, idx) => (
                                        <div key={idx} className="flex items-center justify-between gap-2 p-3 rounded-xl bg-field border border-line text-xs">
                                            <span className="flex items-center gap-1.5 font-medium text-t1 min-w-0 truncate">
                                                {t.fromName} <ArrowRight className="w-3.5 h-3.5 text-teal-500 shrink-0" /> {t.toName}
                                            </span>
                                            <span className="font-bold text-teal-500 tabular-nums shrink-0">{fmtMoney(t.amount)}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </Card>
            )}

            {groups.length === 0 ? (
                <Card className="p-10 text-center space-y-3">
                    <Users className="w-8 h-8 text-teal-500 mx-auto" />
                    <h2 className="text-base font-bold text-t1">No split groups yet</h2>
                    <p className="text-xs text-t2 max-w-sm mx-auto">
                        Create a group for your next trip, flatmates, family celebration, or office lunch to split bills cleanly.
                    </p>
                    <Button pill size="sm" onClick={() => setShowCreateGroup(true)}>
                        <Plus className="w-3.5 h-3.5" />
                        Create First Group
                    </Button>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Group Sidebar List */}
                    <div className="lg:col-span-4 space-y-3">
                        {groups.map((g) => {
                            const active = g.id === activeGroupId;
                            const typeMeta = GROUP_TYPES.find((t) => t.value === g.type) || GROUP_TYPES[0];
                            return (
                                <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => selectGroup(g.id)}
                                    className={cn(
                                        'w-full text-left p-4 rounded-2xl border transition-all cursor-pointer',
                                        active
                                            ? 'liquid-card border-teal-500/50 shadow-sm'
                                            : 'bg-field border-line hover:bg-hover',
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-t1 truncate">
                                                <span className="mr-1.5">{typeMeta.emoji}</span>
                                                {g.name}
                                            </p>
                                            <p className="text-[11px] text-t3 mt-0.5">{g.members.length} member{g.members.length === 1 ? '' : 's'} · {g.expenses.length} expense{g.expenses.length === 1 ? '' : 's'}</p>
                                        </div>
                                        <span className="text-sm font-bold text-t1 tabular-nums shrink-0">{fmtMoney(g.totalSpent, g.currency)}</span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Active Group Detail */}
                    {activeGroup && (
                        <div className="lg:col-span-8 space-y-4">
                            <Card className="p-5 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <h2 className="text-lg font-bold font-display text-t1">{activeGroup.name}</h2>
                                        {activeGroup.description && <p className="text-xs text-t2 mt-0.5">{activeGroup.description}</p>}
                                        <div className="flex flex-wrap gap-1.5 mt-2">
                                            {activeGroup.members.map((m) => (
                                                <span key={m.id} className="px-2 py-0.5 rounded-full bg-field border border-line text-[11px] text-t2">
                                                    {m.name}
                                                </span>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setShowAddMember(true)}
                                                className="px-2 py-0.5 rounded-full border border-dashed border-line text-[11px] text-teal-500 hover:bg-hover inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <UserPlus className="w-3 h-3" /> Add
                                            </button>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button pill size="sm" onClick={openAddExpenseModal}>
                                            <Plus className="w-3.5 h-3.5" /> Add Split
                                        </Button>
                                        <Button pill variant="outline" size="sm" onClick={() => openSettle()}>
                                            <HandCoins className="w-3.5 h-3.5" /> Settle Up
                                        </Button>
                                        <Button
                                            pill
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setShareScope('group');
                                                setShowShareModal(true);
                                            }}
                                        >
                                            <Share2 className="w-3.5 h-3.5" /> Share
                                        </Button>
                                        {confirmDeleteGroupId === activeGroup.id ? (
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteGroup(activeGroup.id)}
                                                    className="h-8 px-3 rounded-full bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                                                >
                                                    Confirm Delete
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDeleteGroupId(null)}
                                                    className="h-8 px-2.5 rounded-full border border-line bg-field text-t2 text-xs font-medium cursor-pointer"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setConfirmDeleteGroupId(activeGroup.id)}
                                                aria-label={`Delete group ${activeGroup.name}`}
                                                className="h-8 w-8 rounded-full border border-line hover:bg-rose-500/15 text-t3 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                                title="Delete group"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Suggested Transfers */}
                                <div className="pt-3 border-t border-line space-y-2">
                                    <p className="text-[11px] font-semibold uppercase tracking-wide text-t3">Net Settlement Plan</p>
                                    {activeGroup.transfers.length === 0 ? (
                                        <p className="text-xs text-emerald-500 flex items-center gap-1.5">
                                            <CheckCircle2 className="w-4 h-4" /> All settled up!
                                        </p>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            {activeGroup.transfers.map((t, idx) => (
                                                <div key={idx} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-field border border-line text-xs">
                                                    <span className="flex items-center gap-1.5 text-t1 min-w-0 truncate">
                                                        <strong>{t.fromName}</strong>
                                                        <ArrowRight className="w-3 h-3 text-teal-500 shrink-0" />
                                                        <strong>{t.toName}</strong>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => openSettle(t)}
                                                        aria-label={`Settle ${fmtMoney(t.amount, activeGroup.currency)} from ${t.fromName} to ${t.toName}`}
                                                        className="font-bold text-teal-500 hover:underline tabular-nums cursor-pointer shrink-0"
                                                    >
                                                        {fmtMoney(t.amount, activeGroup.currency)}
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </Card>

                            {/* Expenses with Per-Share Verification */}
                            <Card className="p-5 space-y-3">
                                <h3 className="text-sm font-bold text-t1">Shared Expenses & Member Verification</h3>
                                {activeGroup.expenses.length === 0 ? (
                                    <p className="text-xs text-t3 py-6 text-center">No shared expenses yet. Click "Add Split" to start tracking.</p>
                                ) : (
                                    <div className="space-y-3">
                                        {activeGroup.expenses.map((exp) => (
                                            <div key={exp.id} className="p-3.5 rounded-2xl bg-field border border-line space-y-2.5">
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="text-sm font-bold text-t1 truncate">{exp.title}</p>
                                                        <p className="text-[11px] text-t3">
                                                            Paid by <strong className="text-t2">{exp.paidByName}</strong> · {exp.date} · {exp.splitMethod} split
                                                            {exp.notes ? ` · ${exp.notes}` : ''}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <span className="text-sm font-bold text-t1 tabular-nums">{fmtMoney(exp.amount, activeGroup.currency)}</span>
                                                        {confirmDeleteExpId === exp.id ? (
                                                            <span className="inline-flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDeleteExpense(exp.id)}
                                                                    className="px-2 py-0.5 rounded-lg bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                                                                >
                                                                    Delete
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConfirmDeleteExpId(null)}
                                                                    className="px-2 py-0.5 rounded-lg bg-hover text-t2 text-[11px] cursor-pointer"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </span>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => setConfirmDeleteExpId(exp.id)}
                                                                aria-label={`Delete expense ${exp.title}`}
                                                                className="h-7 w-7 rounded-lg hover:bg-rose-500/15 text-t3 hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                                                title="Delete expense"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-line">
                                                    {exp.shares.map((sh) => (
                                                        <div key={sh.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-line bg-[var(--surface-card)] text-[11px]">
                                                            <span className="font-medium text-t1">{sh.memberName}</span>
                                                            <span className="text-t3 tabular-nums">{fmtMoney(sh.amount, activeGroup.currency)}</span>
                                                            {sh.verificationStatus === 'verified' ? (
                                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" title="Verified" />
                                                            ) : sh.verificationStatus === 'disputed' ? (
                                                                <AlertTriangle className="w-3.5 h-3.5 text-rose-500" title={sh.verificationNote || 'Disputed'} />
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 ml-0.5">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleVerify(exp.id, sh.id, 'verified')}
                                                                        className="text-emerald-500 hover:underline font-semibold cursor-pointer"
                                                                    >
                                                                        Verify
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setDisputeTarget({ expId: exp.id, shareId: sh.id, memberName: sh.memberName });
                                                                            setDisputeNote('');
                                                                        }}
                                                                        className="text-rose-500 hover:underline cursor-pointer"
                                                                    >
                                                                        Flag
                                                                    </button>
                                                                </span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </Card>
                        </div>
                    )}
                </div>
            )}

            {/* Create Group Modal */}
            {showCreateGroup && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <form onSubmit={handleCreateGroup} role="dialog" aria-modal="true" aria-label="Create Split Group" className="w-full max-w-md rounded-3xl liquid-panel border border-line p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Create Split Group</h3>
                            <button type="button" onClick={() => setShowCreateGroup(false)} aria-label="Close" className="text-t3 hover:text-t1 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Group name (e.g., Manali Trip, Flat 302)"
                            value={newGroup.name}
                            onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1 focus:outline-none"
                        />
                        <div className="grid grid-cols-3 gap-2">
                            {GROUP_TYPES.map((t) => (
                                <button
                                    key={t.value}
                                    type="button"
                                    onClick={() => setNewGroup({ ...newGroup, type: t.value })}
                                    className={cn(
                                        'px-2 py-2 rounded-xl border text-xs font-medium cursor-pointer',
                                        newGroup.type === t.value ? 'bg-teal-500/15 border-teal-500/40 text-teal-500' : 'bg-field border-line text-t2',
                                    )}
                                >
                                    {t.emoji} {t.label}
                                </button>
                            ))}
                        </div>
                        <div className="space-y-2 max-h-40 overflow-y-auto">
                            <p className="text-xs font-semibold text-t2">Invite Friends (emails enable live sync)</p>
                            {newGroup.members.map((m, idx) => (
                                <div key={idx} className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Name"
                                        value={m.name}
                                        onChange={(e) => {
                                            const copy = [...newGroup.members];
                                            copy[idx] = { ...copy[idx], name: e.target.value };
                                            setNewGroup({ ...newGroup, members: copy });
                                        }}
                                        className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                    />
                                    <input
                                        type="email"
                                        placeholder="Email (optional)"
                                        value={m.email}
                                        onChange={(e) => {
                                            const copy = [...newGroup.members];
                                            copy[idx] = { ...copy[idx], email: e.target.value };
                                            setNewGroup({ ...newGroup, members: copy });
                                        }}
                                        className="px-3 py-2 rounded-xl bg-field border border-line text-xs text-t1"
                                    />
                                </div>
                            ))}
                            <button
                                type="button"
                                onClick={() => setNewGroup({ ...newGroup, members: [...newGroup.members, { name: '', email: '' }] })}
                                className="text-xs font-semibold text-teal-500 hover:underline cursor-pointer"
                            >
                                + Add another member
                            </button>
                        </div>
                        <Button pill type="submit" size="md" className="w-full justify-center">Create Group</Button>
                    </form>
                </div>
            )}

            {/* Add Member Modal */}
            {showAddMember && activeGroup && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <form onSubmit={handleAddMember} role="dialog" aria-modal="true" aria-label="Add Member" className="w-full max-w-sm rounded-3xl liquid-panel border border-line p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Add Member</h3>
                            <button type="button" onClick={() => setShowAddMember(false)} aria-label="Close" className="text-t3 hover:text-t1 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Friend's name"
                            value={newMember.name}
                            onChange={(e) => setNewMember({ ...newMember, name: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        />
                        <input
                            type="email"
                            placeholder="Email for live notifications"
                            value={newMember.email}
                            onChange={(e) => setNewMember({ ...newMember, email: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        />
                        <Button pill type="submit" size="md" className="w-full justify-center">Add Member</Button>
                    </form>
                </div>
            )}

            {/* Add Shared Expense Modal */}
            {showAddExpense && activeGroup && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <form onSubmit={handleAddExpense} role="dialog" aria-modal="true" aria-label="Add Shared Expense" className="w-full max-w-md rounded-3xl liquid-panel border border-line p-6 space-y-3.5 max-h-[88vh] overflow-y-auto">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Add Shared Expense</h3>
                            <button type="button" onClick={() => setShowAddExpense(false)} aria-label="Close" className="text-t3 hover:text-t1 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                        <input
                            type="text"
                            required
                            placeholder="Expense title (e.g., Dinner, Cab, Hotel)"
                            value={newExp.title}
                            onChange={(e) => setNewExp({ ...newExp, title: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        />
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="number"
                                required
                                min="1"
                                step="0.01"
                                placeholder="Amount"
                                value={newExp.amount}
                                onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })}
                                className="px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                            />
                            <select
                                value={newExp.paidByMemberId}
                                onChange={(e) => setNewExp({ ...newExp, paidByMemberId: e.target.value })}
                                className="px-3 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                            >
                                {activeGroup.members.map((m) => (
                                    <option key={m.id} value={m.id}>Paid by {m.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="date"
                                aria-label="Expense date"
                                value={newExp.date}
                                onChange={(e) => setNewExp({ ...newExp, date: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-field border border-line text-sm text-t1"
                            />
                            <input
                                type="text"
                                aria-label="Expense notes"
                                placeholder="Notes (optional)"
                                value={newExp.notes}
                                onChange={(e) => setNewExp({ ...newExp, notes: e.target.value })}
                                className="px-3 py-2 rounded-xl bg-field border border-line text-sm text-t1"
                            />
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                            {SPLIT_METHODS.map((sm) => (
                                <button
                                    key={sm.value}
                                    type="button"
                                    onClick={() => setNewExp({ ...newExp, splitMethod: sm.value })}
                                    className={cn(
                                        'px-2 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer',
                                        newExp.splitMethod === sm.value ? 'bg-teal-500/15 border-teal-500/40 text-teal-500' : 'bg-field border-line text-t2',
                                    )}
                                >
                                    {sm.label}
                                </button>
                            ))}
                        </div>
                        <div className="space-y-2 max-h-40 overflow-y-auto pt-1">
                            {activeGroup.members.map((m) => {
                                const alloc = newExp.allocations[m.id] || { included: true, value: '' };
                                return (
                                    <div key={m.id} className="flex items-center justify-between gap-2 text-xs">
                                        <label className="flex items-center gap-2 text-t1 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={alloc.included}
                                                onChange={(e) =>
                                                    setNewExp({
                                                        ...newExp,
                                                        allocations: { ...newExp.allocations, [m.id]: { ...alloc, included: e.target.checked } },
                                                    })
                                                }
                                            />
                                            {m.name}
                                        </label>
                                        {newExp.splitMethod !== 'equal' && alloc.included && (
                                            <input
                                                type="number"
                                                step="0.01"
                                                placeholder={newExp.splitMethod === 'percent' ? '%' : newExp.splitMethod === 'shares' ? 'shares' : 'amt'}
                                                value={alloc.value}
                                                onChange={(e) =>
                                                    setNewExp({
                                                        ...newExp,
                                                        allocations: { ...newExp.allocations, [m.id]: { ...alloc, value: e.target.value } },
                                                    })
                                                }
                                                className="w-24 px-2 py-1 rounded-lg bg-field border border-line text-xs text-t1 text-right"
                                            />
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                        {(newExp.splitMethod === 'exact' || newExp.splitMethod === 'percent') && (() => {
                            const amt = Number(newExp.amount) || 0;
                            const included = activeGroup.members.filter((m) => newExp.allocations[m.id]?.included !== false);
                            const sum = included.reduce((s, m) => s + Number(newExp.allocations[m.id]?.value || 0), 0);
                            const target = newExp.splitMethod === 'percent' ? 100 : amt;
                            const diff = target - sum;
                            const valid = Math.abs(diff) <= 0.05 && target > 0;
                            return (
                                <div className={cn('px-3 py-2 rounded-xl border text-[11px] font-medium tabular-nums', valid ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-amber-500/10 border-amber-500/30 text-amber-500')}>
                                    {newExp.splitMethod === 'percent'
                                        ? `Allocated: ${sum.toFixed(1)}% / 100%${valid ? ' ✓' : diff > 0 ? ` (${diff.toFixed(1)}% remaining)` : ` (${Math.abs(diff).toFixed(1)}% over)`}`
                                        : `Allocated: ${sum.toFixed(2)} / ${amt.toFixed(2)}${valid ? ' ✓' : diff > 0 ? ` (${diff.toFixed(2)} remaining)` : ` (${Math.abs(diff).toFixed(2)} over)`}`}
                                </div>
                            );
                        })()}
                        <Button pill type="submit" size="md" className="w-full justify-center">Save & Broadcast</Button>
                    </form>
                </div>
            )}

            {/* Settle Up Modal */}
            {showSettleModal && activeGroup && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <form onSubmit={handleRecordSettlement} role="dialog" aria-modal="true" aria-label="Record Settlement" className="w-full max-w-sm rounded-3xl liquid-panel border border-line p-6 space-y-3.5">
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Record Settlement</h3>
                            <button type="button" onClick={() => setShowSettleModal(false)} aria-label="Close" className="text-t3 hover:text-t1 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                        <select
                            value={settleForm.fromMemberId}
                            onChange={(e) => setSettleForm({ ...settleForm, fromMemberId: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        >
                            {activeGroup.members.map((m) => <option key={m.id} value={m.id}>From: {m.name}</option>)}
                        </select>
                        <select
                            value={settleForm.toMemberId}
                            onChange={(e) => setSettleForm({ ...settleForm, toMemberId: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        >
                            {activeGroup.members.map((m) => <option key={m.id} value={m.id}>To: {m.name}</option>)}
                        </select>
                        <input
                            type="number"
                            required
                            min="1"
                            step="0.01"
                            placeholder="Amount"
                            value={settleForm.amount}
                            onChange={(e) => setSettleForm({ ...settleForm, amount: e.target.value })}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        />
                        <select
                            value={settleForm.method}
                            onChange={(e) => setSettleForm({ ...settleForm, method: e.target.value })}
                            className="w-full px-3 py-2.5 rounded-xl bg-field border border-line text-sm text-t1"
                        >
                            <option value="upi">UPI</option>
                            <option value="netbanking">Bank Transfer</option>
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                        </select>
                        <Button pill type="submit" size="md" className="w-full justify-center">Record Payment</Button>
                    </form>
                </div>
            )}

            {/* Inline Dispute Flag Modal */}
            {disputeTarget && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleVerify(disputeTarget.expId, disputeTarget.shareId, 'disputed', disputeNote.trim());
                        }}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Flag share"
                        className="w-full max-w-sm rounded-3xl liquid-panel border border-line p-6 space-y-4"
                    >
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-t1">Flag {disputeTarget.memberName}’s share</h3>
                            <button type="button" onClick={() => setDisputeTarget(null)} aria-label="Close" className="text-t3 hover:text-t1 cursor-pointer">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <textarea
                            rows={3}
                            placeholder="Reason for flagging this share (optional)..."
                            value={disputeNote}
                            onChange={(e) => setDisputeNote(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl bg-field border border-line text-sm text-t1 resize-none"
                            autoFocus
                        />
                        <div className="flex items-center justify-end gap-2">
                            <Button pill type="button" variant="outline" size="sm" onClick={() => setDisputeTarget(null)}>Cancel</Button>
                            <Button pill type="submit" variant="danger" size="sm">Flag Share</Button>
                        </div>
                    </form>
                </div>
            )}

            <ShareReportModal
                open={showShareModal}
                onClose={() => setShowShareModal(false)}
                reportType="split_settlement"
                title={shareScope === 'multi' ? 'Multi-Event Settlement Summary' : `${activeGroup?.name || 'Split'} Settlement Report`}
                subtitle="Read-only balances & simplified transfers"
                payload={sharePayload}
                excelRows={excelRows}
                excelSheetName="Split Expenses"
            />
        </div>
    );
};

export default Splitwise;
