import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from '../utils/format';
import { cn } from '../utils/cn';

const MonthSelector = ({ value, onChange, className }) => {
    const current = getCurrentMonthKey();
    const isCurrent = value === current;

    return (
        <div className={cn('inline-flex items-center rounded-full border border-line bg-field p-1 gap-0.5', className)}>
            <button
                type="button"
                onClick={() => onChange(shiftMonthKey(value, -1))}
                className="p-1.5 rounded-full text-t2 hover:text-t1 hover:bg-hover transition-colors cursor-pointer"
                aria-label="Previous month"
            >
                <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs sm:text-sm font-semibold text-t1 min-w-[120px] text-center whitespace-nowrap">
                {formatMonthLabel(value)}
            </span>
            <button
                type="button"
                onClick={() => onChange(shiftMonthKey(value, 1))}
                className="p-1.5 rounded-full text-t2 hover:text-t1 hover:bg-hover transition-colors cursor-pointer"
                aria-label="Next month"
            >
                <ChevronRight className="w-4 h-4" />
            </button>
            {!isCurrent && (
                <button
                    type="button"
                    onClick={() => onChange(current)}
                    className="ml-0.5 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-teal-500/15 text-teal-500 hover:bg-teal-500/25 transition-colors cursor-pointer"
                >
                    Today
                </button>
            )}
        </div>
    );
};

export default MonthSelector;
