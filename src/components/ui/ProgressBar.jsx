import React from 'react';
import { cn } from '../../utils/cn';

const ProgressBar = ({ value = 0, colorClass, colorStyle, className, heightClass = 'h-2' }) => {
    const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    return (
        <div className={cn('w-full bg-field border border-line/40 rounded-full overflow-hidden', heightClass, className)}>
            <div
                className={cn('h-full rounded-full transition-all duration-500 ease-out', colorClass)}
                style={{ width: `${pct}%`, ...(colorStyle ? { backgroundColor: colorStyle } : {}) }}
            />
        </div>
    );
};

export default ProgressBar;
