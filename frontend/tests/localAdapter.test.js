import { describe, it, expect, beforeEach } from 'vitest';
import { localApi } from '../src/api/localAdapter';

describe('localAdapter core CRUD and guards', () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it('supports expense create, list, update, and remove', async () => {
        const created = await localApi.expenses.create({
            title: 'Test Espresso',
            amount: 220,
            category: 'dining',
            paymentMode: 'upi',
            date: '2026-12-20',
            notes: 'Morning run',
            isFixed: false,
        });
        expect(created.data.id).toBeTruthy();
        expect(created.data.title).toBe('Test Espresso');

        const listed = await localApi.expenses.list({ search: 'Test Espresso' });
        expect(listed.data.some((e) => e.id === created.data.id)).toBe(true);

        const updated = await localApi.expenses.update(created.data.id, { amount: 250 });
        expect(updated.data.amount).toBe(250);

        await localApi.expenses.remove(created.data.id);
        const afterRemove = await localApi.expenses.list({ search: 'Test Espresso' });
        expect(afterRemove.data.some((e) => e.id === created.data.id)).toBe(false);
    });

    it('rejects duplicate future.convert calls on an already-converted item', async () => {
        const created = await localApi.future.create({
            title: 'Planned Headphones',
            amount: 3500,
            category: 'shopping',
            horizon: 'month',
            plannedDate: '2026-12-28',
            paymentMode: 'card',
            priority: 'normal',
            isRecurring: false,
            notes: 'Sale purchase',
        });

        const first = await localApi.future.convert(created.data.id);
        expect(first.data.futureItem.status).toBe('completed');
        expect(first.data.futureItem.linkedExpenseId).toBe(first.data.expense.id);

        await expect(localApi.future.convert(created.data.id)).rejects.toThrow(/already converted/i);
    });

    it('rejects when ID is not found in plans.updateItem and recurring.update', async () => {
        await expect(
            localApi.plans.updateItem('2026-12', 'non-existent-item-id', { amount: 999 }),
        ).rejects.toThrow(/not found/i);

        await expect(
            localApi.recurring.update('non-existent-recurring-id', { amount: 999 }),
        ).rejects.toThrow(/not found/i);
    });
});
