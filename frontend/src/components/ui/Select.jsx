import React, { useId } from 'react';
import { cn } from '../../utils/cn';
import { ChevronDown } from 'lucide-react';

const Select = React.forwardRef(({ className, label, error, hint, id, options = [], groups = null, 'aria-describedby': ariaDescribedBy, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const hintId = hint && !error ? `${selectId}-hint` : undefined;
    const errorId = error ? `${selectId}-error` : undefined;
    const describedBy = [ariaDescribedBy, errorId || hintId].filter(Boolean).join(' ') || undefined;

    return (
        <div className="w-full relative">
            {label && (
                <label htmlFor={selectId} className="block text-xs font-medium text-t2 mb-1.5">
                    {label}
                </label>
            )}
            <div className="relative">
                <select
                    id={selectId}
                    aria-invalid={error ? 'true' : undefined}
                    aria-describedby={describedBy}
                    className={cn(
                        'flex h-10 w-full appearance-none bg-none rounded-xl border border-line bg-field px-3.5 pr-9 py-2 text-sm text-t1 focus:outline-none focus:ring-2 focus:ring-teal-500/35 focus:border-teal-500/60 transition-all cursor-pointer',
                        error && 'border-rose-500 focus:ring-rose-500/30',
                        className,
                    )}
                    ref={ref}
                    {...props}
                >
                    {groups
                        ? groups.map((grp) => (
                              <optgroup key={grp.label} label={grp.label}>
                                  {grp.options.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                          {opt.label}
                                      </option>
                                  ))}
                              </optgroup>
                          ))
                        : options.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                  {opt.label}
                              </option>
                          ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-t3 pointer-events-none" />
            </div>
            {hint && !error && <p id={hintId} className="mt-1 text-[11px] text-t3">{hint}</p>}
            {error && <p id={errorId} role="alert" className="mt-1 text-[11px] text-rose-500">{error}</p>}
        </div>
    );
});

Select.displayName = 'Select';
export default Select;
