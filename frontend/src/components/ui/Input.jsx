import React from 'react';
import { cn } from '../../utils/cn';

const Input = React.forwardRef(({ className, type = 'text', label, error, hint, ...props }, ref) => (
    <div className="w-full">
        {label && <label className="block text-xs font-medium text-t2 mb-1.5">{label}</label>}
        <input
            type={type}
            className={cn(
                'flex h-10 w-full rounded-xl border border-line bg-field px-3.5 py-2 text-sm text-t1 placeholder:text-t3 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500/60 transition-all',
                error && 'border-rose-500 focus:ring-rose-500/30',
                className,
            )}
            ref={ref}
            {...props}
        />
        {hint && !error && <p className="mt-1 text-[11px] text-t3">{hint}</p>}
        {error && <p className="mt-1 text-[11px] text-rose-500">{error}</p>}
    </div>
));

Input.displayName = 'Input';
export default Input;
