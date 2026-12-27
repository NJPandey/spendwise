import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Button from '../src/components/ui/Button';
import Toggle from '../src/components/ui/Toggle';
import Breadcrumbs from '../src/components/ui/Breadcrumbs';
import LiquidProgress from '../src/components/ui/LiquidProgress';
import SegmentedControl from '../src/components/ui/SegmentedControl';
import MonthSelector from '../src/components/MonthSelector';
import CategoryBadge from '../src/components/CategoryBadge';

describe('UI Components', () => {
    it('Button handles click, pill styling, and disabled loading state', () => {
        const onClick = vi.fn();
        const { rerender } = render(
            <Button pill onClick={onClick}>
                Save
            </Button>,
        );
        const btn = screen.getByRole('button', { name: 'Save' });
        expect(btn.className).toContain('rounded-full');
        fireEvent.click(btn);
        expect(onClick).toHaveBeenCalledTimes(1);

        rerender(
            <Button isLoading onClick={onClick}>
                Saving
            </Button>,
        );
        expect(screen.getByRole('button', { name: 'Saving' })).toBeDisabled();
    });

    it('Toggle exposes accessible switch role and emits toggled boolean', () => {
        const onChange = vi.fn();
        render(<Toggle checked={false} onChange={onChange} label="Porcelain Light Mode" />);
        const sw = screen.getByRole('switch');
        expect(sw).toHaveAttribute('aria-checked', 'false');
        fireEvent.click(sw);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    it('Breadcrumbs renders links for ancestors and plain text for current item', () => {
        render(
            <MemoryRouter>
                <Breadcrumbs
                    items={[
                        { label: 'Overview', to: '/' },
                        { label: 'Budgets', to: '/planner' },
                        { label: 'Essentials' },
                    ]}
                />
            </MemoryRouter>,
        );
        expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('href', '/');
        expect(screen.getByRole('link', { name: 'Budgets' })).toHaveAttribute('href', '/planner');
        expect(screen.getByText('Essentials')).toBeInTheDocument();
    });

    it('LiquidProgress displays unclamped over-budget percentage in wave mode', () => {
        render(<LiquidProgress value={145} showWave tone="alert" />);
        expect(screen.getByText('145% used')).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '145');
    });

    it('SegmentedControl switches active selection cleanly', () => {
        const onChange = vi.fn();
        render(
            <SegmentedControl
                value="timeline"
                onChange={onChange}
                options={[
                    { value: 'timeline', label: 'Timeline' },
                    { value: 'table', label: 'Table' },
                ]}
            />,
        );
        fireEvent.click(screen.getByRole('tab', { name: 'Table' }));
        expect(onChange).toHaveBeenCalledWith('table');
    });

    it('MonthSelector navigates previous/next months and shows Today shortcut', () => {
        const onChange = vi.fn();
        render(<MonthSelector value="2025-01" onChange={onChange} />);
        expect(screen.getByText('January 2025')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
        expect(onChange).toHaveBeenCalledWith('2024-12');
        fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
        expect(onChange).toHaveBeenCalledWith('2025-02');
        fireEvent.click(screen.getByRole('button', { name: 'Today' }));
        expect(onChange).toHaveBeenCalledTimes(3);
    });

    it('CategoryBadge renders vector icon with brand color gradient', () => {
        const { container } = render(<CategoryBadge icon="Utensils" color="#F43F5E" size="md" />);
        expect(container.querySelector('svg')).toBeInTheDocument();
    });
});
