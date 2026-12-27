import React from 'react';
import { cn } from '../../utils/cn';

const SegmentedControl = ({ options = [], value, onChange, size = 'md', className, 'aria-label': ariaLabel }) => (
    <div
        role="tablist"
        aria-label={ariaLabel}
        className={cn(
            'inline-flex items-center rounded-full border border-line bg-field p-1 gap-0.5',
            className,
        )}
    >
        {options.map((opt) => {
            const active = value === opt.value;
            return (
                <button
                    key={opt.value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChange(opt.value)}
                    className={cn(
                        'inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition-all duration-200 cursor-pointer whitespace-nowrap',
                        size === 'sm' ? 'px-3 py-1 text-xs' : 'px-3.5 py-1.5 text-xs sm:text-sm',
                        active
                            ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white shadow-sm'
                            : 'text-t2 hover:text-t1',
                    )}
                >
                    {opt.icon && React.createElement(opt.icon, { className: 'w-3.5 h-3.5' })}
                    {opt.label}
                </button>
            );
        })}
    </div>
);

export default SegmentedControl;
