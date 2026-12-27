import crypto from 'node:crypto';
import type { AppDatabase } from '../../db/connection.js';
import { NotFoundError, ValidationError } from '../../shared/errors.js';
import { getTodayKey } from '../../shared/date.js';
import { roundMoney } from '../../shared/types.js';
import {
    computeShares,
    simplifyDebts,
    type NetBalanceEntry,
    type ShareAllocationInput,
    type SplitMethod,
} from './collab.math.js';
import { initCollabSchema } from './collab.schema.js';
import { EVENT_TEMPLATES, EVENT_TEMPLATE_MAP } from './collab.templates.js';

export interface ActorContext {
    email: string;
    name: string;
    isGuestDemo: boolean;
}

export const GUEST_ACTOR: ActorContext = {
    email: 'guest@spendwise.demo',
    name: 'You (Guest)',
    isGuestDemo: true,
};

const normEmail = (e?: string | null) => String(e ?? '').trim().toLowerCase();
const personKeyOf = (name: string, email: string) =>
    email ? `email:${normEmail(email)}` : `name:${name.trim().toLowerCase()}`;

export class CollabService {
    constructor(private readonly db: AppDatabase) {
        initCollabSchema(db);
    }

    // ==================== NOTIFICATIONS ====================

    broadcast(params: {
        recipients: string[];
        level?: 'info' | 'warning' | 'danger' | 'success';
        title: string;
        message: string;
        entityType: string;
        entityId: string;
        actionPath: string;
        actionLabel?: string;
    }) {
        const now = new Date().toISOString();
        const unique = [...new Set(params.recipients.map(normEmail).filter(Boolean))];
        if (unique.length === 0) return;
        const stmt = this.db.prepare(`
            INSERT INTO broadcast_notifications (
                id, recipient_email, level, title, message, entity_type, entity_id,
                action_path, action_label, is_read, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        `);
        for (const recipient of unique) {
            stmt.run(
                crypto.randomUUID(),
                recipient,
                params.level ?? 'info',
                params.title,
                params.message,
                params.entityType,
                params.entityId,
                params.actionPath,
                params.actionLabel ?? 'View',
                now,
            );
        }
    }

    listNotifications(actorEmail: string) {
        const rows = this.db
            .prepare(`
                SELECT * FROM broadcast_notifications
                WHERE recipient_email = ?
                ORDER BY is_read ASC, created_at DESC
                LIMIT 30
            `)
            .all(normEmail(actorEmail)) as Array<Record<string, unknown>>;

        return rows.map((r) => ({
            id: String(r.id),
            level: String(r.level),
            title: String(r.title),
            message: String(r.message),
            entityType: String(r.entity_type),
            entityId: String(r.entity_id),
            actionPath: String(r.action_path),
            actionLabel: String(r.action_label),
            isRead: Number(r.is_read) === 1,
            timestamp: String(r.created_at),
            source: 'collab',
        }));
    }

    markNotificationRead(actorEmail: string, id: string) {
        this.db
            .prepare('UPDATE broadcast_notifications SET is_read = 1 WHERE id = ? AND recipient_email = ?')
            .run(id, normEmail(actorEmail));
        return { id, isRead: true };
    }

    markAllNotificationsRead(actorEmail: string) {
        this.db
            .prepare('UPDATE broadcast_notifications SET is_read = 1 WHERE recipient_email = ?')
            .run(normEmail(actorEmail));
        return { ok: true };
    }

    // ==================== SPLITWISE ====================

    private hydrateGroup(groupRow: Record<string, unknown>) {
        const groupId = String(groupRow.id);
        const members = this.db
            .prepare('SELECT * FROM split_members WHERE group_id = ? ORDER BY created_at ASC')
            .all(groupId) as Array<Record<string, unknown>>;
        const memberById = new Map(members.map((m) => [String(m.id), m]));

        const expenseRows = this.db
            .prepare('SELECT * FROM split_expenses WHERE group_id = ? ORDER BY date DESC, created_at DESC')
            .all(groupId) as Array<Record<string, unknown>>;

        const expenses = expenseRows.map((e) => {
            const expId = String(e.id);
            const shareRows = this.db
                .prepare('SELECT * FROM split_shares WHERE expense_id = ?')
                .all(expId) as Array<Record<string, unknown>>;
            const shares = shareRows.map((s) => {
                const mem = memberById.get(String(s.member_id));
                return {
                    id: String(s.id),
                    memberId: String(s.member_id),
                    memberName: String(mem?.name ?? 'Member'),
                    memberEmail: String(mem?.email ?? ''),
                    amount: roundMoney(Number(s.amount)),
                    shareValue: Number(s.share_value),
                    verificationStatus: String(s.verification_status),
                    verificationNote: String(s.verification_note ?? ''),
                    verifiedAt: s.verified_at ? String(s.verified_at) : null,
                };
            });
            const payer = memberById.get(String(e.paid_by_member_id));
            const verifiedCount = shares.filter((s) => s.verificationStatus === 'verified').length;
            const disputedCount = shares.filter((s) => s.verificationStatus === 'disputed').length;
            return {
                id: expId,
                groupId,
                title: String(e.title),
                amount: roundMoney(Number(e.amount)),
                category: String(e.category),
                paidByMemberId: String(e.paid_by_member_id),
                paidByName: String(payer?.name ?? 'Member'),
                paidByEmail: String(payer?.email ?? ''),
                splitMethod: String(e.split_method) as SplitMethod,
                date: String(e.date),
                notes: String(e.notes ?? ''),
                createdByEmail: String(e.created_by_email),
                createdAt: String(e.created_at),
                verifiedCount,
                disputedCount,
                shares,
            };
        });

        const settlementRows = this.db
            .prepare('SELECT * FROM split_settlements WHERE group_id = ? ORDER BY date DESC, created_at DESC')
            .all(groupId) as Array<Record<string, unknown>>;

        const settlements = settlementRows.map((st) => {
            const fromM = memberById.get(String(st.from_member_id));
            const toM = memberById.get(String(st.to_member_id));
            return {
                id: String(st.id),
                groupId,
                fromMemberId: String(st.from_member_id),
                fromName: String(fromM?.name ?? 'Member'),
                toMemberId: String(st.to_member_id),
                toName: String(toM?.name ?? 'Member'),
                amount: roundMoney(Number(st.amount)),
                date: String(st.date),
                method: String(st.method),
                notes: String(st.notes ?? ''),
                status: String(st.status),
                createdAt: String(st.created_at),
            };
        });

        const { balances, transfers } = this.computeBalancesForGroups([groupId]);
        const totalSpent = roundMoney(expenses.reduce((s, e) => s + e.amount, 0));

        return {
            id: groupId,
            name: String(groupRow.name),
            type: String(groupRow.type),
            currency: String(groupRow.currency),
            description: String(groupRow.description ?? ''),
            color: String(groupRow.color),
            linkedEventId: groupRow.linked_event_id ? String(groupRow.linked_event_id) : null,
            createdByEmail: String(groupRow.created_by_email),
            createdByName: String(groupRow.created_by_name),
            createdAt: String(groupRow.created_at),
            totalSpent,
            members: members.map((m) => ({
                id: String(m.id),
                name: String(m.name),
                email: String(m.email ?? ''),
                phone: String(m.phone ?? ''),
                role: String(m.role),
            })),
            expenses,
            settlements,
            balances,
            transfers,
        };
    }

    listGroups(actor: ActorContext) {
        const email = normEmail(actor.email);
        const rows = this.db
            .prepare(`
                SELECT DISTINCT g.* FROM split_groups g
                LEFT JOIN split_members m ON m.group_id = g.id
                WHERE g.created_by_email = ? OR m.email = ?
                ORDER BY g.updated_at DESC
            `)
            .all(email, email) as Array<Record<string, unknown>>;
        return rows.map((r) => this.hydrateGroup(r));
    }

    getGroup(groupId: string) {
        const row = this.db
            .prepare('SELECT * FROM split_groups WHERE id = ?')
            .get(groupId) as Record<string, unknown> | undefined;
        if (!row) throw new NotFoundError('Split group not found.');
        return this.hydrateGroup(row);
    }

    createGroup(
        actor: ActorContext,
        input: {
            name: string;
            type: string;
            currency?: string;
            description?: string;
            color?: string;
            linkedEventId?: string | null;
            members: Array<{ name: string; email?: string; phone?: string }>;
        },
    ) {
        const now = new Date().toISOString();
        const groupId = crypto.randomUUID();
        const ownerEmail = normEmail(actor.email);

        return this.db.transaction(() => {
            this.db
                .prepare(`
                    INSERT INTO split_groups (
                        id, name, type, currency, description, color,
                        created_by_email, created_by_name, linked_event_id, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `)
                .run(
                    groupId,
                    input.name.trim(),
                    input.type,
                    input.currency ?? 'INR',
                    input.description?.trim() ?? '',
                    input.color ?? '#0D9488',
                    ownerEmail,
                    actor.name,
                    input.linkedEventId ?? null,
                    now,
                    now,
                );

            const hasOwner = input.members.some((m) => normEmail(m.email) === ownerEmail);
            const allMembers = hasOwner
                ? input.members
                : [{ name: actor.name, email: ownerEmail, phone: '' }, ...input.members];

            const memStmt = this.db.prepare(`
                INSERT INTO split_members (id, group_id, name, email, phone, role, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);
            for (const [idx, m] of allMembers.entries()) {
                memStmt.run(
                    crypto.randomUUID(),
                    groupId,
                    m.name.trim(),
                    normEmail(m.email),
                    m.phone?.trim() ?? '',
                    idx === 0 || normEmail(m.email) === ownerEmail ? 'organizer' : 'member',
                    now,
                );
            }

            this.broadcast({
                recipients: allMembers.map((m) => normEmail(m.email)).filter((e) => e && e !== ownerEmail),
                level: 'info',
                title: `Added to split group: ${input.name}`,
                message: `${actor.name} invited you to track and verify shared expenses.`,
                entityType: 'split_group',
                entityId: groupId,
                actionPath: `/splits?group=${groupId}`,
                actionLabel: 'Open Group',
            });

            return this.getGroup(groupId);
        });
    }

    addMember(actor: ActorContext, groupId: string, input: { name: string; email?: string; phone?: string }) {
        const group = this.getGroup(groupId);
        const now = new Date().toISOString();
        const memEmail = normEmail(input.email);
        this.db
            .prepare(`
                INSERT INTO split_members (id, group_id, name, email, phone, role, created_at)
                VALUES (?, ?, ?, ?, ?, 'member', ?)
            `)
            .run(crypto.randomUUID(), groupId, input.name.trim(), memEmail, input.phone?.trim() ?? '', now);
        this.db.prepare('UPDATE split_groups SET updated_at = ? WHERE id = ?').run(now, groupId);

        if (memEmail && memEmail !== normEmail(actor.email)) {
            this.broadcast({
                recipients: [memEmail],
                level: 'info',
                title: `Joined "${group.name}"`,
                message: `${actor.name} added you to this split group.`,
                entityType: 'split_group',
                entityId: groupId,
                actionPath: `/splits?group=${groupId}`,
                actionLabel: 'View Splits',
            });
        }
        return this.getGroup(groupId);
    }

    deleteGroup(groupId: string) {
        const res = this.db.prepare('DELETE FROM split_groups WHERE id = ?').run(groupId);
        if (Number(res.changes) === 0) throw new NotFoundError('Split group not found.');
        return { deletedId: groupId };
    }

    addExpense(
        actor: ActorContext,
        groupId: string,
        input: {
            title: string;
            amount: number;
            category?: string;
            paidByMemberId: string;
            splitMethod: SplitMethod;
            date: string;
            notes?: string;
            allocations: ShareAllocationInput[];
        },
    ) {
        const group = this.getGroup(groupId);
        const shares = computeShares(input.amount, input.splitMethod, input.allocations);
        const now = new Date().toISOString();
        const expenseId = crypto.randomUUID();

        return this.db.transaction(() => {
            this.db
                .prepare(`
                    INSERT INTO split_expenses (
                        id, group_id, title, amount, category, paid_by_member_id, split_method,
                        date, notes, created_by_email, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `)
                .run(
                    expenseId,
                    groupId,
                    input.title.trim(),
                    roundMoney(input.amount),
                    input.category ?? 'others',
                    input.paidByMemberId,
                    input.splitMethod,
                    input.date,
                    input.notes?.trim() ?? '',
                    normEmail(actor.email),
                    now,
                    now,
                );

            const shareStmt = this.db.prepare(`
                INSERT INTO split_shares (id, expense_id, member_id, amount, share_value, verification_status, verification_note, verified_at)
                VALUES (?, ?, ?, ?, ?, ?, '', ?)
            `);
            for (const sh of shares) {
                const mem = group.members.find((m) => m.id === sh.memberId);
                const autoVerified = mem && normEmail(mem.email) === normEmail(actor.email);
                shareStmt.run(
                    crypto.randomUUID(),
                    expenseId,
                    sh.memberId,
                    sh.amount,
                    sh.shareValue,
                    autoVerified ? 'verified' : 'pending',
                    autoVerified ? now : null,
                );
            }

            this.db.prepare('UPDATE split_groups SET updated_at = ? WHERE id = ?').run(now, groupId);

            // Broadcast to all participants in this group
            const recipients = group.members
                .map((m) => normEmail(m.email))
                .filter((e) => e && (actor.isGuestDemo || e !== normEmail(actor.email)));
            this.broadcast({
                recipients: recipients.length ? recipients : [normEmail(actor.email)],
                level: 'info',
                title: `New split in ${group.name}: ${input.title}`,
                message: `${actor.name} added ${input.amount} (${input.splitMethod} split). Please verify your share.`,
                entityType: 'split_expense',
                entityId: expenseId,
                actionPath: `/splits?group=${groupId}`,
                actionLabel: 'Verify Split',
            });

            return this.getGroup(groupId);
        });
    }

    deleteExpense(groupId: string, expenseId: string) {
        const res = this.db
            .prepare('DELETE FROM split_expenses WHERE id = ? AND group_id = ?')
            .run(expenseId, groupId);
        if (Number(res.changes) === 0) throw new NotFoundError('Split expense not found.');
        return this.getGroup(groupId);
    }

    verifyShare(
        actor: ActorContext,
        expenseId: string,
        shareId: string,
        input: { status: 'verified' | 'disputed'; note?: string },
    ) {
        const share = this.db
            .prepare('SELECT * FROM split_shares WHERE id = ? AND expense_id = ?')
            .get(shareId, expenseId) as Record<string, unknown> | undefined;
        if (!share) throw new NotFoundError('Share record not found.');
        const expense = this.db
            .prepare('SELECT * FROM split_expenses WHERE id = ?')
            .get(expenseId) as Record<string, unknown>;
        const groupId = String(expense.group_id);
        const now = new Date().toISOString();

        this.db
            .prepare(`
                UPDATE split_shares
                SET verification_status = ?, verification_note = ?, verified_at = ?
                WHERE id = ?
            `)
            .run(input.status, input.note?.trim() ?? '', now, shareId);

        const group = this.getGroup(groupId);
        const recipients = group.members.map((m) => normEmail(m.email)).filter(Boolean);
        this.broadcast({
            recipients,
            level: input.status === 'disputed' ? 'warning' : 'success',
            title:
                input.status === 'disputed'
                    ? `Split flagged: ${String(expense.title)}`
                    : `Split verified: ${String(expense.title)}`,
            message:
                input.status === 'disputed'
                    ? `${actor.name} requested a review${input.note ? `: "${input.note}"` : '.'}`
                    : `${actor.name} verified their share in ${group.name}.`,
            entityType: 'split_expense',
            entityId: expenseId,
            actionPath: `/splits?group=${groupId}`,
            actionLabel: 'Review',
        });

        return group;
    }

    recordSettlement(
        actor: ActorContext,
        groupId: string,
        input: {
            fromMemberId: string;
            toMemberId: string;
            amount: number;
            date?: string;
            method?: string;
            notes?: string;
        },
    ) {
        if (input.fromMemberId === input.toMemberId) {
            throw new ValidationError('Payer and receiver must be different members.');
        }
        const group = this.getGroup(groupId);
        const fromM = group.members.find((m) => m.id === input.fromMemberId);
        const toM = group.members.find((m) => m.id === input.toMemberId);
        if (!fromM || !toM) throw new ValidationError('Invalid settlement members.');

        const now = new Date().toISOString();
        const id = crypto.randomUUID();
        this.db
            .prepare(`
                INSERT INTO split_settlements (
                    id, group_id, from_member_id, to_member_id, amount, date, method,
                    notes, status, created_by_email, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'recorded', ?, ?)
            `)
            .run(
                id,
                groupId,
                input.fromMemberId,
                input.toMemberId,
                roundMoney(input.amount),
                input.date ?? getTodayKey(),
                input.method ?? 'upi',
                input.notes?.trim() ?? '',
                normEmail(actor.email),
                now,
            );
        this.db.prepare('UPDATE split_groups SET updated_at = ? WHERE id = ?').run(now, groupId);

        this.broadcast({
            recipients: [normEmail(fromM.email), normEmail(toM.email), normEmail(actor.email)].filter(Boolean),
            level: 'success',
            title: `Settlement recorded in ${group.name}`,
            message: `${fromM.name} paid ${toM.name} ${roundMoney(input.amount)} via ${(input.method ?? 'upi').toUpperCase()}.`,
            entityType: 'split_settlement',
            entityId: id,
            actionPath: `/splits?group=${groupId}`,
            actionLabel: 'View Group',
        });

        return this.getGroup(groupId);
    }

    /**
     * Computes balances and minimum-cash-flow transfers across ONE group,
     * MULTIPLE selected groups, or a specific subset of expenses!
     */
    computeBalancesForGroups(groupIds: string[], expenseIds?: string[]) {
        if (!groupIds.length && (!expenseIds || !expenseIds.length)) {
            return { balances: [] as NetBalanceEntry[], transfers: [], totalIncluded: 0, expenseCount: 0 };
        }

        const ledger = new Map<string, NetBalanceEntry>();
        const ensurePerson = (name: string, email: string): NetBalanceEntry => {
            const key = personKeyOf(name, email);
            let entry = ledger.get(key);
            if (!entry) {
                entry = {
                    personKey: key,
                    name,
                    email: normEmail(email),
                    paid: 0,
                    owed: 0,
                    settledIn: 0,
                    settledOut: 0,
                    net: 0,
                };
                ledger.set(key, entry);
            }
            return entry;
        };

        let totalIncluded = 0;
        let expenseCount = 0;
        const selectedExpSet = expenseIds && expenseIds.length > 0 ? new Set(expenseIds) : null;

        for (const gid of groupIds) {
            const members = this.db
                .prepare('SELECT * FROM split_members WHERE group_id = ?')
                .all(gid) as Array<Record<string, unknown>>;
            const memberById = new Map(members.map((m) => [String(m.id), m]));
            for (const m of members) {
                ensurePerson(String(m.name), String(m.email ?? ''));
            }

            const expenses = this.db
                .prepare('SELECT * FROM split_expenses WHERE group_id = ?')
                .all(gid) as Array<Record<string, unknown>>;

            for (const e of expenses) {
                const eid = String(e.id);
                if (selectedExpSet && !selectedExpSet.has(eid)) continue;
                const amt = roundMoney(Number(e.amount));
                totalIncluded += amt;
                expenseCount++;

                const payer = memberById.get(String(e.paid_by_member_id));
                if (payer) {
                    ensurePerson(String(payer.name), String(payer.email ?? '')).paid += amt;
                }

                const shares = this.db
                    .prepare('SELECT * FROM split_shares WHERE expense_id = ?')
                    .all(eid) as Array<Record<string, unknown>>;
                for (const s of shares) {
                    const m = memberById.get(String(s.member_id));
                    if (m) {
                        ensurePerson(String(m.name), String(m.email ?? '')).owed += roundMoney(Number(s.amount));
                    }
                }
            }

            // Include settlements when computing full group(s) settlement (not partial expense subset)
            if (!selectedExpSet) {
                const settlements = this.db
                    .prepare('SELECT * FROM split_settlements WHERE group_id = ?')
                    .all(gid) as Array<Record<string, unknown>>;
                for (const st of settlements) {
                    const amt = roundMoney(Number(st.amount));
                    const fromM = memberById.get(String(st.from_member_id));
                    const toM = memberById.get(String(st.to_member_id));
                    if (fromM) ensurePerson(String(fromM.name), String(fromM.email ?? '')).settledOut += amt;
                    if (toM) ensurePerson(String(toM.name), String(toM.email ?? '')).settledIn += amt;
                }
            }
        }

        const balances = [...ledger.values()].map((b) => {
            const paid = roundMoney(b.paid);
            const owed = roundMoney(b.owed);
            const settledOut = roundMoney(b.settledOut);
            const settledIn = roundMoney(b.settledIn);
            return {
                ...b,
                paid,
                owed,
                settledOut,
                settledIn,
                net: roundMoney(paid - owed + settledOut - settledIn),
            };
        });

        const transfers = simplifyDebts(balances);
        return {
            balances: balances.sort((a, b) => b.net - a.net),
            transfers,
            totalIncluded: roundMoney(totalIncluded),
            expenseCount,
        };
    }

    // ==================== EVENT PLANNER ====================

    getEventTemplates() {
        return EVENT_TEMPLATES;
    }

    private hydrateEvent(row: Record<string, unknown>) {
        const eventId = String(row.id);
        const budgetItems = this.db
            .prepare('SELECT * FROM event_budget_items WHERE event_id = ? ORDER BY created_at ASC')
            .all(eventId) as Array<Record<string, unknown>>;
        const guests = this.db
            .prepare('SELECT * FROM event_guests WHERE event_id = ? ORDER BY created_at ASC')
            .all(eventId) as Array<Record<string, unknown>>;
        const tasks = this.db
            .prepare('SELECT * FROM event_tasks WHERE event_id = ? ORDER BY completed ASC, created_at ASC')
            .all(eventId) as Array<Record<string, unknown>>;
        const members = this.db
            .prepare('SELECT * FROM event_members WHERE event_id = ? ORDER BY created_at ASC')
            .all(eventId) as Array<Record<string, unknown>>;

        const totalPlanned = roundMoney(budgetItems.reduce((s, b) => s + Number(b.planned_amount), 0));
        const totalActual = roundMoney(budgetItems.reduce((s, b) => s + Number(b.actual_amount), 0));
        const totalAdvance = roundMoney(budgetItems.reduce((s, b) => s + Number(b.advance_amount ?? 0), 0));
        const budgetTotal = roundMoney(Number(row.budget_total));
        const baseForBalance = totalActual > 0 ? totalActual : totalPlanned;
        const balanceDue = roundMoney(Math.max(0, baseForBalance - totalAdvance));
        const confirmedGuests = guests
            .filter((g) => g.rsvp_status === 'confirmed')
            .reduce((s, g) => s + 1 + Number(g.plus_ones || 0), 0);
        const totalInvitedHeads = guests.reduce((s, g) => s + 1 + Number(g.plus_ones || 0), 0);
        const completedTasks = tasks.filter((t) => Number(t.completed) === 1).length;

        const parseLineItems = (raw: unknown) => {
            try {
                const parsed = JSON.parse(String(raw || '[]'));
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        };

        return {
            id: eventId,
            title: String(row.title),
            type: String(row.type),
            eventDate: String(row.event_date),
            location: String(row.location ?? ''),
            guestTarget: Number(row.guest_target),
            budgetTotal,
            currency: String(row.currency),
            description: String(row.description ?? ''),
            color: String(row.color),
            status: String(row.status),
            linkedSplitGroupId: row.linked_split_group_id ? String(row.linked_split_group_id) : null,
            createdByEmail: String(row.created_by_email),
            createdByName: String(row.created_by_name),
            createdAt: String(row.created_at),
            summary: {
                totalPlanned,
                totalActual,
                totalAdvance,
                balanceDue,
                remaining: roundMoney((budgetTotal > 0 ? budgetTotal : totalPlanned) - totalActual),
                confirmedGuests,
                totalInvitedHeads,
                completedTasks,
                totalTasks: tasks.length,
            },
            members: members.map((m) => ({
                id: String(m.id),
                name: String(m.name),
                email: String(m.email ?? ''),
                role: String(m.role),
            })),
            budgetItems: budgetItems.map((b) => {
                const plannedAmount = roundMoney(Number(b.planned_amount));
                const actualAmount = roundMoney(Number(b.actual_amount));
                const advanceAmount = roundMoney(Number(b.advance_amount ?? 0));
                const lineItems = parseLineItems(b.line_items_json);
                const lineItemsTotal = roundMoney(
                    lineItems.reduce((s: number, it: { qty?: number; unitPrice?: number }) => s + (Number(it.qty) || 1) * (Number(it.unitPrice) || 0), 0),
                );
                const effectiveTotal = actualAmount > 0 ? actualAmount : plannedAmount;
                return {
                    id: String(b.id),
                    category: String(b.category),
                    title: String(b.title),
                    plannedAmount,
                    actualAmount,
                    advanceAmount,
                    advancePaidDate: b.advance_paid_date ? String(b.advance_paid_date) : null,
                    advanceMode: String(b.advance_mode ?? 'upi'),
                    balanceDue: roundMoney(Math.max(0, effectiveTotal - advanceAmount)),
                    dueDate: b.due_date ? String(b.due_date) : null,
                    vendorName: String(b.vendor_name ?? ''),
                    vendorPhone: String(b.vendor_phone ?? ''),
                    vendorEmail: String(b.vendor_email ?? ''),
                    vendorAddress: String(b.vendor_address ?? ''),
                    lineItems,
                    lineItemsTotal,
                    status: String(b.status),
                    assignedTo: String(b.assigned_to ?? ''),
                    notes: String(b.notes ?? ''),
                };
            }),
            guests: guests.map((g) => ({
                id: String(g.id),
                name: String(g.name),
                email: String(g.email ?? ''),
                phone: String(g.phone ?? ''),
                groupTag: String(g.group_tag),
                plusOnes: Number(g.plus_ones || 0),
                rsvpStatus: String(g.rsvp_status),
                notes: String(g.notes ?? ''),
            })),
            tasks: tasks.map((t) => ({
                id: String(t.id),
                title: String(t.title),
                dueDate: t.due_date ? String(t.due_date) : null,
                assignedTo: String(t.assigned_to ?? ''),
                priority: String(t.priority),
                completed: Number(t.completed) === 1,
            })),
        };
    }

    listEvents(actor: ActorContext) {
        const email = normEmail(actor.email);
        const rows = this.db
            .prepare(`
                SELECT DISTINCT e.* FROM events e
                LEFT JOIN event_members m ON m.event_id = e.id
                WHERE e.created_by_email = ? OR m.email = ?
                ORDER BY e.event_date ASC, e.created_at DESC
            `)
            .all(email, email) as Array<Record<string, unknown>>;
        return rows.map((r) => this.hydrateEvent(r));
    }

    getEvent(eventId: string) {
        const row = this.db
            .prepare('SELECT * FROM events WHERE id = ?')
            .get(eventId) as Record<string, unknown> | undefined;
        if (!row) throw new NotFoundError('Event not found.');
        return this.hydrateEvent(row);
    }

    createEvent(
        actor: ActorContext,
        input: {
            title: string;
            type: string;
            eventDate: string;
            location?: string;
            guestTarget?: number;
            budgetTotal?: number;
            currency?: string;
            description?: string;
            applyTemplate?: boolean;
            collaborators?: Array<{ name: string; email?: string }>;
        },
    ) {
        const tpl = EVENT_TEMPLATE_MAP.get(input.type as never);
        const budget = input.budgetTotal && input.budgetTotal > 0 ? input.budgetTotal : tpl?.defaultBudget ?? 20000;
        const guests = input.guestTarget && input.guestTarget > 0 ? input.guestTarget : tpl?.defaultGuests ?? 20;
        const color = tpl?.color ?? '#2563EB';
        const now = new Date().toISOString();
        const eventId = crypto.randomUUID();
        const ownerEmail = normEmail(actor.email);

        return this.db.transaction(() => {
            this.db
                .prepare(`
                    INSERT INTO events (
                        id, title, type, event_date, location, guest_target, budget_total, currency,
                        description, color, status, created_by_email, created_by_name, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planning', ?, ?, ?, ?)
                `)
                .run(
                    eventId,
                    input.title.trim(),
                    input.type,
                    input.eventDate,
                    input.location?.trim() ?? '',
                    guests,
                    roundMoney(budget),
                    input.currency ?? 'INR',
                    input.description?.trim() ?? '',
                    color,
                    ownerEmail,
                    actor.name,
                    now,
                    now,
                );

            this.db
                .prepare('INSERT INTO event_members (id, event_id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
                .run(crypto.randomUUID(), eventId, actor.name, ownerEmail, 'organizer', now);

            for (const c of input.collaborators ?? []) {
                this.db
                    .prepare('INSERT INTO event_members (id, event_id, name, email, role, created_at) VALUES (?, ?, ?, ?, ?, ?)')
                    .run(crypto.randomUUID(), eventId, c.name.trim(), normEmail(c.email), 'collaborator', now);
            }

            if (input.applyTemplate !== false && tpl) {
                const bStmt = this.db.prepare(`
                    INSERT INTO event_budget_items (
                        id, event_id, category, title, planned_amount, actual_amount, vendor_name,
                        vendor_phone, status, assigned_to, notes, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 0, '', '', 'planned', '', '', ?, ?)
                `);
                for (const item of tpl.budgetItems) {
                    bStmt.run(
                        crypto.randomUUID(),
                        eventId,
                        item.category,
                        item.title,
                        Math.round((budget * item.sharePct) / 100),
                        now,
                        now,
                    );
                }

                const tStmt = this.db.prepare(`
                    INSERT INTO event_tasks (id, event_id, title, due_date, assigned_to, priority, completed, created_at, updated_at)
                    VALUES (?, ?, ?, ?, '', ?, 0, ?, ?)
                `);
                for (const task of tpl.tasks) {
                    tStmt.run(crypto.randomUUID(), eventId, task.title, input.eventDate, task.priority, now, now);
                }
            }

            const invitees = (input.collaborators ?? []).map((c) => normEmail(c.email)).filter((e) => e && e !== ownerEmail);
            if (invitees.length > 0) {
                this.broadcast({
                    recipients: invitees,
                    level: 'info',
                    title: `Event invite: ${input.title}`,
                    message: `${actor.name} invited you to collaborate on ${tpl?.label ?? 'an event'}.`,
                    entityType: 'event',
                    entityId: eventId,
                    actionPath: `/events?event=${eventId}`,
                    actionLabel: 'Open Event',
                });
            }

            return this.getEvent(eventId);
        });
    }

    deleteEvent(eventId: string) {
        const res = this.db.prepare('DELETE FROM events WHERE id = ?').run(eventId);
        if (Number(res.changes) === 0) throw new NotFoundError('Event not found.');
        return { deletedId: eventId };
    }

    updateEvent(eventId: string, patch: Record<string, unknown>) {
        const existing = this.db
            .prepare('SELECT * FROM events WHERE id = ?')
            .get(eventId) as Record<string, unknown> | undefined;
        if (!existing) throw new NotFoundError('Event not found.');
        this.db
            .prepare(`
                UPDATE events
                SET title = ?, type = ?, event_date = ?, location = ?, guest_target = ?,
                    budget_total = ?, description = ?, status = ?, updated_at = ?
                WHERE id = ?
            `)
            .run(
                String(patch.title ?? existing.title).trim(),
                String(patch.type ?? existing.type),
                String(patch.eventDate ?? existing.event_date),
                patch.location !== undefined ? String(patch.location).trim() : String(existing.location ?? ''),
                patch.guestTarget !== undefined ? Math.max(1, Number(patch.guestTarget)) : Number(existing.guest_target),
                patch.budgetTotal !== undefined ? roundMoney(Number(patch.budgetTotal)) : Number(existing.budget_total),
                patch.description !== undefined ? String(patch.description).trim() : String(existing.description ?? ''),
                String(patch.status ?? existing.status),
                new Date().toISOString(),
                eventId,
            );
        return this.getEvent(eventId);
    }

    addBudgetItem(
        eventId: string,
        input: {
            category: string;
            title: string;
            plannedAmount: number;
            actualAmount?: number;
            advanceAmount?: number;
            advancePaidDate?: string | null;
            advanceMode?: string;
            dueDate?: string | null;
            vendorName?: string;
            vendorPhone?: string;
            vendorEmail?: string;
            vendorAddress?: string;
            lineItems?: Array<{ id?: string; name: string; qty: number; unitPrice: number; notes?: string }>;
            status?: string;
            assignedTo?: string;
            notes?: string;
        },
    ) {
        this.getEvent(eventId);
        const now = new Date().toISOString();
        const normalizedLines = (input.lineItems ?? []).map((it) => ({
            id: it.id || crypto.randomUUID(),
            name: it.name.trim(),
            qty: Math.max(0.01, Number(it.qty) || 1),
            unitPrice: roundMoney(Number(it.unitPrice) || 0),
            notes: it.notes?.trim() ?? '',
        }));
        this.db
            .prepare(`
                INSERT INTO event_budget_items (
                    id, event_id, category, title, planned_amount, actual_amount,
                    advance_amount, advance_paid_date, advance_mode, due_date,
                    vendor_name, vendor_phone, vendor_email, vendor_address,
                    line_items_json, status, assigned_to, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                crypto.randomUUID(),
                eventId,
                input.category.trim(),
                input.title.trim(),
                roundMoney(input.plannedAmount),
                roundMoney(input.actualAmount ?? 0),
                roundMoney(input.advanceAmount ?? 0),
                input.advancePaidDate ?? null,
                input.advanceMode ?? 'upi',
                input.dueDate ?? null,
                input.vendorName?.trim() ?? '',
                input.vendorPhone?.trim() ?? '',
                input.vendorEmail?.trim() ?? '',
                input.vendorAddress?.trim() ?? '',
                JSON.stringify(normalizedLines),
                input.status ?? 'planned',
                input.assignedTo?.trim() ?? '',
                input.notes?.trim() ?? '',
                now,
                now,
            );
        return this.getEvent(eventId);
    }

    updateBudgetItem(eventId: string, itemId: string, patch: Record<string, unknown>) {
        const existing = this.db
            .prepare('SELECT * FROM event_budget_items WHERE id = ? AND event_id = ?')
            .get(itemId, eventId) as Record<string, unknown> | undefined;
        if (!existing) throw new NotFoundError('Budget item not found.');

        let nextLineItemsJson = String(existing.line_items_json ?? '[]');
        if (Array.isArray(patch.lineItems)) {
            const normalized = (patch.lineItems as Array<{ id?: string; name?: string; qty?: number; unitPrice?: number; notes?: string }>)
                .filter((it) => String(it.name ?? '').trim())
                .map((it) => ({
                    id: it.id || crypto.randomUUID(),
                    name: String(it.name ?? '').trim(),
                    qty: Math.max(0.01, Number(it.qty) || 1),
                    unitPrice: roundMoney(Number(it.unitPrice) || 0),
                    notes: String(it.notes ?? '').trim(),
                }));
            nextLineItemsJson = JSON.stringify(normalized);
        }

        this.db
            .prepare(`
                UPDATE event_budget_items
                SET title = ?, category = ?, planned_amount = ?, actual_amount = ?,
                    advance_amount = ?, advance_paid_date = ?, advance_mode = ?, due_date = ?,
                    vendor_name = ?, vendor_phone = ?, vendor_email = ?, vendor_address = ?,
                    line_items_json = ?, status = ?, assigned_to = ?, notes = ?, updated_at = ?
                WHERE id = ?
            `)
            .run(
                String(patch.title ?? existing.title),
                String(patch.category ?? existing.category),
                patch.plannedAmount !== undefined ? roundMoney(Number(patch.plannedAmount)) : Number(existing.planned_amount),
                patch.actualAmount !== undefined ? roundMoney(Number(patch.actualAmount)) : Number(existing.actual_amount),
                patch.advanceAmount !== undefined ? roundMoney(Number(patch.advanceAmount)) : Number(existing.advance_amount ?? 0),
                patch.advancePaidDate !== undefined ? (patch.advancePaidDate ? String(patch.advancePaidDate) : null) : (existing.advance_paid_date ? String(existing.advance_paid_date) : null),
                String(patch.advanceMode ?? existing.advance_mode ?? 'upi'),
                patch.dueDate !== undefined ? (patch.dueDate ? String(patch.dueDate) : null) : (existing.due_date ? String(existing.due_date) : null),
                patch.vendorName !== undefined ? String(patch.vendorName) : String(existing.vendor_name ?? ''),
                patch.vendorPhone !== undefined ? String(patch.vendorPhone) : String(existing.vendor_phone ?? ''),
                patch.vendorEmail !== undefined ? String(patch.vendorEmail) : String(existing.vendor_email ?? ''),
                patch.vendorAddress !== undefined ? String(patch.vendorAddress) : String(existing.vendor_address ?? ''),
                nextLineItemsJson,
                String(patch.status ?? existing.status),
                patch.assignedTo !== undefined ? String(patch.assignedTo) : String(existing.assigned_to ?? ''),
                patch.notes !== undefined ? String(patch.notes) : String(existing.notes ?? ''),
                new Date().toISOString(),
                itemId,
            );
        return this.getEvent(eventId);
    }

    deleteBudgetItem(eventId: string, itemId: string) {
        this.db.prepare('DELETE FROM event_budget_items WHERE id = ? AND event_id = ?').run(itemId, eventId);
        return this.getEvent(eventId);
    }

    addGuest(
        eventId: string,
        input: { name: string; email?: string; phone?: string; groupTag?: string; plusOnes?: number; rsvpStatus?: string; notes?: string },
    ) {
        this.getEvent(eventId);
        this.db
            .prepare(`
                INSERT INTO event_guests (id, event_id, name, email, phone, group_tag, plus_ones, rsvp_status, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
                crypto.randomUUID(),
                eventId,
                input.name.trim(),
                normEmail(input.email),
                input.phone?.trim() ?? '',
                input.groupTag?.trim() ?? 'Family',
                input.plusOnes ?? 0,
                input.rsvpStatus ?? 'invited',
                input.notes?.trim() ?? '',
                new Date().toISOString(),
            );
        return this.getEvent(eventId);
    }

    updateGuestRsvp(eventId: string, guestId: string, rsvpStatus: string) {
        this.db
            .prepare('UPDATE event_guests SET rsvp_status = ? WHERE id = ? AND event_id = ?')
            .run(rsvpStatus, guestId, eventId);
        return this.getEvent(eventId);
    }

    deleteGuest(eventId: string, guestId: string) {
        this.db.prepare('DELETE FROM event_guests WHERE id = ? AND event_id = ?').run(guestId, eventId);
        return this.getEvent(eventId);
    }

    addTask(eventId: string, input: { title: string; dueDate?: string | null; assignedTo?: string; priority?: string }) {
        this.getEvent(eventId);
        const now = new Date().toISOString();
        this.db
            .prepare(`
                INSERT INTO event_tasks (id, event_id, title, due_date, assigned_to, priority, completed, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
            `)
            .run(
                crypto.randomUUID(),
                eventId,
                input.title.trim(),
                input.dueDate ?? null,
                input.assignedTo?.trim() ?? '',
                input.priority ?? 'normal',
                now,
                now,
            );
        return this.getEvent(eventId);
    }

    toggleTask(eventId: string, taskId: string, completed: boolean) {
        this.db
            .prepare('UPDATE event_tasks SET completed = ?, updated_at = ? WHERE id = ? AND event_id = ?')
            .run(completed ? 1 : 0, new Date().toISOString(), taskId, eventId);
        return this.getEvent(eventId);
    }

    deleteTask(eventId: string, taskId: string) {
        this.db.prepare('DELETE FROM event_tasks WHERE id = ? AND event_id = ?').run(taskId, eventId);
        return this.getEvent(eventId);
    }

    syncEventToSplitwise(actor: ActorContext, eventId: string) {
        const event = this.getEvent(eventId);
        if (event.linkedSplitGroupId) {
            return { group: this.getGroup(event.linkedSplitGroupId), created: false };
        }
        const group = this.createGroup(actor, {
            name: `${event.title} (Event Split)`,
            type: 'event',
            currency: event.currency,
            description: `Auto-linked from Event Planner (${event.eventDate})`,
            color: event.color,
            linkedEventId: eventId,
            members: event.members.map((m) => ({ name: m.name, email: m.email })),
        });
        this.db.prepare('UPDATE events SET linked_split_group_id = ? WHERE id = ?').run(group.id, eventId);

        const organizer = group.members[0];
        if (organizer) {
            for (const b of event.budgetItems) {
                if (b.actualAmount > 0) {
                    this.addExpense(actor, group.id, {
                        title: b.title,
                        amount: b.actualAmount,
                        category: 'entertainment',
                        paidByMemberId: organizer.id,
                        splitMethod: 'equal',
                        date: event.eventDate,
                        notes: b.vendorName ? `Vendor: ${b.vendorName}` : 'Synced from Event Planner',
                        allocations: group.members.map((m) => ({ memberId: m.id })),
                    });
                }
            }
        }
        return { group: this.getGroup(group.id), created: true };
    }

    // ==================== SHAREABLE REPORTS ====================

    createSharedReport(
        actor: ActorContext,
        input: {
            reportType: 'monthly_expense' | 'event_plan' | 'split_settlement';
            title: string;
            subtitle?: string;
            expiresInDays?: number | null;
            payload: unknown;
        },
    ) {
        const token = crypto.randomBytes(18).toString('base64url');
        const now = new Date();
        const expiresAt =
            input.expiresInDays && input.expiresInDays > 0
                ? new Date(now.getTime() + input.expiresInDays * 86400000).toISOString()
                : null;

        this.db
            .prepare(`
                INSERT INTO shared_reports (
                    token, report_type, title, subtitle, created_by_email, created_by_name,
                    payload_json, views_count, expires_at, revoked, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?)
            `)
            .run(
                token,
                input.reportType,
                input.title.trim(),
                input.subtitle?.trim() ?? '',
                normEmail(actor.email),
                actor.name,
                JSON.stringify(input.payload),
                expiresAt,
                now.toISOString(),
            );

        return {
            token,
            reportType: input.reportType,
            title: input.title.trim(),
            subtitle: input.subtitle?.trim() ?? '',
            expiresAt,
            createdAt: now.toISOString(),
        };
    }

    getSharedReport(token: string) {
        const row = this.db
            .prepare('SELECT * FROM shared_reports WHERE token = ?')
            .get(token) as Record<string, unknown> | undefined;
        if (!row || Number(row.revoked) === 1) {
            throw new NotFoundError('This shared report link is invalid or has been revoked.');
        }
        if (row.expires_at && new Date(String(row.expires_at)).getTime() <= Date.now()) {
            throw new NotFoundError('This shared report link has expired.');
        }
        this.db.prepare('UPDATE shared_reports SET views_count = views_count + 1 WHERE token = ?').run(token);
        return {
            token: String(row.token),
            reportType: String(row.report_type),
            title: String(row.title),
            subtitle: String(row.subtitle ?? ''),
            createdByName: String(row.created_by_name),
            viewsCount: Number(row.views_count) + 1,
            expiresAt: row.expires_at ? String(row.expires_at) : null,
            createdAt: String(row.created_at),
            payload: JSON.parse(String(row.payload_json)),
        };
    }

    listMySharedReports(actor: ActorContext) {
        const rows = this.db
            .prepare('SELECT token, report_type, title, subtitle, views_count, expires_at, revoked, created_at FROM shared_reports WHERE created_by_email = ? ORDER BY created_at DESC')
            .all(normEmail(actor.email)) as Array<Record<string, unknown>>;
        return rows.map((r) => ({
            token: String(r.token),
            reportType: String(r.report_type),
            title: String(r.title),
            subtitle: String(r.subtitle ?? ''),
            viewsCount: Number(r.views_count),
            expiresAt: r.expires_at ? String(r.expires_at) : null,
            revoked: Number(r.revoked) === 1,
            createdAt: String(r.created_at),
        }));
    }

    revokeSharedReport(actor: ActorContext, token: string) {
        this.db
            .prepare('UPDATE shared_reports SET revoked = 1 WHERE token = ? AND created_by_email = ?')
            .run(token, normEmail(actor.email));
        return { token, revoked: true };
    }

    // ==================== DEMO SEEDING ====================

    seedDemo() {
        const count = (this.db.prepare('SELECT COUNT(*) AS c FROM split_groups').get() as { c: number }).c;
        if (count > 0) return;

        const today = getTodayKey();
        const goa = this.createGroup(GUEST_ACTOR, {
            name: 'Goa Friends Trip',
            type: 'trip',
            description: 'Long weekend villa, flights, scooters & beach dinners',
            color: '#0D9488',
            members: [
                { name: 'You (Guest)', email: GUEST_ACTOR.email },
                { name: 'Riya Sharma', email: 'riya@example.com' },
                { name: 'Kabir Mehta', email: 'kabir@example.com' },
                { name: 'Arjun Nair', email: 'arjun@example.com' },
            ],
        });
        const [you, riya, kabir, arjun] = goa.members;
        if (you && riya && kabir && arjun) {
            this.addExpense(GUEST_ACTOR, goa.id, {
                title: 'Beachfront Villa (3 nights)',
                amount: 18000,
                category: 'travel',
                paidByMemberId: you.id,
                splitMethod: 'equal',
                date: today,
                notes: 'North Goa pool villa',
                allocations: goa.members.map((m) => ({ memberId: m.id })),
            });
            this.addExpense(GUEST_ACTOR, goa.id, {
                title: 'Seafood Shack Dinner',
                amount: 4800,
                category: 'dining',
                paidByMemberId: riya.id,
                splitMethod: 'equal',
                date: today,
                allocations: goa.members.map((m) => ({ memberId: m.id })),
            });
            this.addExpense(GUEST_ACTOR, goa.id, {
                title: 'Scooter Rentals & Fuel',
                amount: 2400,
                category: 'transport',
                paidByMemberId: kabir.id,
                splitMethod: 'shares',
                date: today,
                allocations: [
                    { memberId: you.id, value: 1 },
                    { memberId: riya.id, value: 1 },
                    { memberId: kabir.id, value: 2 },
                    { memberId: arjun.id, value: 1 },
                ],
            });
        }

        const flat = this.createGroup(GUEST_ACTOR, {
            name: 'Flat 402 Sharing',
            type: 'room',
            description: 'Monthly rent, cook, maid, wifi & electricity',
            color: '#2563EB',
            members: [
                { name: 'You (Guest)', email: GUEST_ACTOR.email },
                { name: 'Kabir Mehta', email: 'kabir@example.com' },
                { name: 'Dev Verma', email: 'dev@example.com' },
            ],
        });
        const [fYou, fKabir, fDev] = flat.members;
        if (fYou && fKabir && fDev) {
            this.addExpense(GUEST_ACTOR, flat.id, {
                title: 'Electricity & Fiber WiFi',
                amount: 4200,
                category: 'utilities',
                paidByMemberId: fKabir.id,
                splitMethod: 'equal',
                date: today,
                allocations: flat.members.map((m) => ({ memberId: m.id })),
            });
        }

        // Seed curated events (Wedding + Birthday + Kitty Party)
        const futureDate = (daysAhead: number) => {
            const d = new Date();
            d.setDate(d.getDate() + daysAhead);
            return getTodayKey(d);
        };

        const bday = this.createEvent(GUEST_ACTOR, {
            title: "Riya's 28th Birthday Bash",
            type: 'birthday',
            eventDate: futureDate(18),
            location: 'Rooftop Bistro, Indiranagar',
            guestTarget: 28,
            budgetTotal: 30000,
            description: 'Surprise rooftop dinner, custom cake & polaroid booth',
            collaborators: [{ name: 'Kabir Mehta', email: 'kabir@example.com' }],
        });
        this.addGuest(bday.id, { name: 'Kabir Mehta', groupTag: 'Friends', rsvpStatus: 'confirmed', plusOnes: 0 });
        this.addGuest(bday.id, { name: 'Arjun Nair', groupTag: 'Friends', rsvpStatus: 'confirmed', plusOnes: 1 });
        this.addGuest(bday.id, { name: 'Meera Kapoor', groupTag: 'Family', rsvpStatus: 'maybe', plusOnes: 0 });
        if (bday.budgetItems[0]) {
            this.updateBudgetItem(bday.id, bday.budgetItems[0].id, {
                actualAmount: 7500,
                advanceAmount: 3000,
                advancePaidDate: getTodayKey(),
                advanceMode: 'upi',
                status: 'deposit_paid',
                vendorName: 'Skyline Bistro',
                vendorPhone: '+91 98450 22334',
                vendorEmail: 'events@skylinebistro.in',
                vendorAddress: '100 Feet Road, Indiranagar',
                lineItems: [
                    { name: 'Rooftop Table Reservation', qty: 1, unitPrice: 4000, notes: '28 seats' },
                    { name: 'Custom Cake & Candles', qty: 1, unitPrice: 2500, notes: 'Chocolate truffle' },
                    { name: 'Welcome Drinks', qty: 2, unitPrice: 500, notes: 'Pitchers' },
                ],
                notes: 'Token paid via UPI — confirm playlist 2 days prior.',
            });
        }

        this.createEvent(GUEST_ACTOR, {
            title: 'Family Kitty Party — January',
            type: 'kitty_party',
            eventDate: futureDate(12),
            location: 'Home Lounge / Cafe',
            guestTarget: 12,
            budgetTotal: 15000,
            description: 'Retro theme, tambola rounds & winner hampers',
        });

        this.createEvent(GUEST_ACTOR, {
            title: 'Mehta-Sharma Wedding Plan',
            type: 'wedding',
            eventDate: futureDate(120),
            location: 'Udaipur Heritage Resort',
            guestTarget: 200,
            budgetTotal: 900000,
            description: '2-day destination celebration with family & friends',
        });
    }
}
