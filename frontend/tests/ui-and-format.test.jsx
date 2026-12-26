import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Card from '../src/components/ui/Card';
import Input from '../src/components/ui/Input';
import Select from '../src/components/ui/Select';
import ProgressBar from '../src/components/ui/ProgressBar';
import { ToastContainer } from '../src/components/ui/Toast';
import {
    formatCurrency,
    formatCompactCurrency,
    formatDate,
    formatMonthLabel,
    getTodayKey,
    shiftMonthKey,
} from '../src/utils/format';

describe('Additional UI components & formatting utilities', () => {
    it('renders Card, Input, Select, ProgressBar, and ToastContainer cleanly', () => {
        const onChange = vi.fn();
        const onSelect = vi.fn();
        const onDismiss = vi.fn();

        render(
            <div>
                <Card data-testid="card">Card Content</Card>
                <Input label="Amount" placeholder="0" value="100" onChange={onChange} />
                <Select
                    label="Mode"
                    value="upi"
                    onChange={onSelect}
                    options={[
                        { value: 'upi', label: 'UPI' },
                        { value: 'cash', label: 'Cash' },
                    ]}
                />
                <ProgressBar value={65} />
                <ToastContainer toasts={[{ id: 't1', message: 'Saved!', type: 'success' }]} onDismiss={onDismiss} />
            </div>,
        );

        expect(screen.getByTestId('card')).toHaveTextContent('Card Content');
        fireEvent.change(screen.getByPlaceholderText('0'), { target: { value: '250' } });
        expect(onChange).toHaveBeenCalled();

        fireEvent.change(screen.getByDisplayValue('UPI'), { target: { value: 'cash' } });
        expect(onSelect).toHaveBeenCalled();

        expect(screen.getByText('Saved!')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
        expect(onDismiss).toHaveBeenCalledWith('t1');
    });

    it('formats currency, compact currency, dates, and shifts month keys accurately', () => {
        expect(formatCurrency(12500, 'INR')).toContain('12,500');
        expect(formatCurrency(125, 'USD')).toContain('125');
        expect(formatCompactCurrency(125000, 'INR')).toBeTruthy();
        expect(getTodayKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
        expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
        expect(formatDate('2026-12-26')).toBe('26 Dec 2026');
        expect(formatMonthLabel('2026-12')).toBe('December 2026');
    });
});
