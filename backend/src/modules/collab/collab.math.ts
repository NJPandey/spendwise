import { ValidationError } from '../../shared/errors.js';

export type SplitMethod = 'equal' | 'exact' | 'percent' | 'shares';

export interface ShareAllocationInput {
    memberId: string;
    value?: number; // exact amount, percent (0-100), or share weight
}

export interface ComputedShare {
    memberId: string;
    amount: number;
    shareValue: number;
}

const toCents = (n: number): number => Math.round(n * 100);
const fromCents = (c: number): number => Math.round(c) / 100;

/**
 * Remainder-safe split share calculator ensuring SUM(shares) === amount exactly to the cent/paisa.
 */
export function computeShares(
    totalAmount: number,
    method: SplitMethod,
    allocations: ShareAllocationInput[],
): ComputedShare[] {
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
        throw new ValidationError('Amount must be greater than zero.');
    }
    if (!allocations.length) {
        throw new ValidationError('At least one participant is required.');
    }

    const totalCents = toCents(totalAmount);

    if (method === 'equal') {
        const count = allocations.length;
        const base = Math.floor(totalCents / count);
        let remainder = totalCents - base * count;
        return allocations.map((a) => {
            const extra = remainder > 0 ? 1 : 0;
            if (remainder > 0) remainder--;
            return {
                memberId: a.memberId,
                amount: fromCents(base + extra),
                shareValue: 1,
            };
        });
    }

    for (const a of allocations) {
        const v = Number(a.value ?? 0);
        if (!Number.isFinite(v) || v < 0) {
            throw new ValidationError('Allocation values must be finite non-negative numbers.');
        }
    }

    if (method === 'exact') {
        const sumCents = allocations.reduce((s, a) => s + toCents(Number(a.value ?? 0)), 0);
        if (Math.abs(sumCents - totalCents) > 1) {
            throw new ValidationError(
                `Exact splits must add up to ${fromCents(totalCents).toFixed(2)} (currently ${fromCents(sumCents).toFixed(2)}).`,
            );
        }
        return allocations.map((a, idx) => {
            const c = toCents(Number(a.value ?? 0));
            const adj = idx === 0 ? totalCents - sumCents : 0;
            return {
                memberId: a.memberId,
                amount: fromCents(Math.max(0, c + adj)),
                shareValue: fromCents(Math.max(0, c + adj)),
            };
        });
    }

    if (method === 'percent') {
        const totalPct = allocations.reduce((s, a) => s + Number(a.value ?? 0), 0);
        if (Math.abs(totalPct - 100) > 0.1) {
            throw new ValidationError(`Percentages must add up to 100% (currently ${totalPct.toFixed(1)}%).`);
        }
        const raw = allocations.map((a) => {
            const pct = Number(a.value ?? 0);
            const exactCents = (totalCents * pct) / 100;
            return { memberId: a.memberId, pct, cents: Math.floor(exactCents), frac: exactCents - Math.floor(exactCents) };
        });
        let remainder = totalCents - raw.reduce((s, r) => s + r.cents, 0);
        const byFrac = [...raw].sort((a, b) => b.frac - a.frac);
        for (let i = 0; i < byFrac.length && remainder > 0; i++) {
            byFrac[i]!.cents += 1;
            remainder--;
        }
        return raw.map((r) => ({ memberId: r.memberId, amount: fromCents(r.cents), shareValue: r.pct }));
    }

    // shares
    const totalWeight = allocations.reduce((s, a) => s + Number(a.value ?? 0), 0);
    if (totalWeight <= 0) {
        throw new ValidationError('Total shares must be greater than zero.');
    }
    const raw = allocations.map((a) => {
        const w = Math.max(0, Number(a.value ?? 0));
        const exactCents = (totalCents * w) / totalWeight;
        return { memberId: a.memberId, w, cents: Math.floor(exactCents), frac: exactCents - Math.floor(exactCents) };
    });
    let remainder = totalCents - raw.reduce((s, r) => s + r.cents, 0);
    const byFrac = [...raw].sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < byFrac.length && remainder > 0; i++) {
        byFrac[i]!.cents += 1;
        remainder--;
    }
    return raw.map((r) => ({ memberId: r.memberId, amount: fromCents(r.cents), shareValue: r.w }));
}

export interface NetBalanceEntry {
    personKey: string;
    name: string;
    email: string;
    paid: number;
    owed: number;
    settledIn: number;
    settledOut: number;
    net: number; // positive = should receive, negative = owes
}

export interface SimplifiedTransfer {
    fromKey: string;
    fromName: string;
    fromEmail: string;
    toKey: string;
    toName: string;
    toEmail: string;
    amount: number;
}

/**
 * Greedy minimum-cash-flow debt simplifier.
 * Produces the smallest practical list of transfers to settle everyone across
 * either a single event/group OR multiple selected groups/expenses!
 */
export function simplifyDebts(balances: NetBalanceEntry[]): SimplifiedTransfer[] {
    const creditors = balances
        .filter((b) => toCents(b.net) > 0)
        .map((b) => ({ ...b, rem: toCents(b.net) }))
        .sort((a, b) => b.rem - a.rem);

    const debtors = balances
        .filter((b) => toCents(b.net) < 0)
        .map((b) => ({ ...b, rem: Math.abs(toCents(b.net)) }))
        .sort((a, b) => b.rem - a.rem);

    const transfers: SimplifiedTransfer[] = [];
    let ci = 0;
    let di = 0;

    while (ci < creditors.length && di < debtors.length) {
        const cred = creditors[ci]!;
        const debt = debtors[di]!;
        const settleCents = Math.min(cred.rem, debt.rem);

        if (settleCents > 0) {
            transfers.push({
                fromKey: debt.personKey,
                fromName: debt.name,
                fromEmail: debt.email,
                toKey: cred.personKey,
                toName: cred.name,
                toEmail: cred.email,
                amount: fromCents(settleCents),
            });
        }

        cred.rem -= settleCents;
        debt.rem -= settleCents;
        if (cred.rem === 0) ci++;
        if (debt.rem === 0) di++;
    }

    return transfers;
}
