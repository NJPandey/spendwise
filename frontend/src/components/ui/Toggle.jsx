import React, { useId } from 'react';
import { cn } from '../../utils/cn';

const Toggle = ({ checked, onChange, label, description, disabled = false, className, 'aria-label': ariaLabel }) => {
    const labelId = useId();
    const descId = useId();

    return (
        <div className={cn('flex items-center justify-between gap-4', className)}>
            {(label || description) && (
                <div className="min-w-0">
                    {label && <p id={labelId} className="text-sm font-medium text-t1">{label}</p>}
                    {description && <p id={descId} className="text-xs text-t3 mt-0.5">{description}</p>}
                </div>
            )}
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={ariaLabel || undefined}
                aria-labelledby={!ariaLabel && label ? labelId : undefined}
                aria-describedby={description ? descId : undefined}
                disabled={disabled}
                onClick={() => onChange(!checked)}
                className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-all duration-200 cursor-pointer disabled:opacity-50',
                    checked
                        ? 'bg-gradient-to-r from-teal-500 to-blue-500 border-teal-400/40 shadow-[0_0_12px_rgba(20,184,166,0.35)]'
                        : 'bg-field border-line',
                )}
            >
                <span
                    className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-200',
                        checked ? 'translate-x-[22px]' : 'translate-x-[3px]',
                    )}
                />
            </button>
        </div>
    );
};

export default Toggle;
