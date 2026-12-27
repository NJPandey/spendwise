import React, { useId } from 'react';
import { cn } from '../../utils/cn';

const Input = React.forwardRef(({ className, type = 'text', label, error, hint, id, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const hintId = hint && !error ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [ariaDescribedBy, errorId || hintId].filter(Boolean).join(' ') || undefined;

    return (
        <div className="w-full">
            {label && (
                <label htmlFor={inputId} className="block text-xs font-medium text-t2 mb-1.5">
                    {label}
                </label>
            )}
            <input
                id={inputId}
                type={type}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={describedBy}
                className={cn(
                    'flex h-10 w-full rounded-xl border border-line bg-field px-3.5 py-2 text-sm text-t1 placeholder:text-t3 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500/60 transition-all',
                    error && 'border-rose-500 focus:ring-rose-500/30',
                    className,
                )}
                ref={ref}
                {...props}
            />
            {hint && !error && <p id={hintId} className="mt-1 text-[11px] text-t3">{hint}</p>}
            {error && <p id={errorId} role="alert" className="mt-1 text-[11px] text-rose-500">{error}</p>}
        </div>
    );
});

Input.displayName = 'Input';
export default Input;
