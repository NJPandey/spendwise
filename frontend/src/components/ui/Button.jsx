import React from 'react';
import { cn } from '../../utils/cn';
import { Loader2 } from 'lucide-react';

const Button = React.forwardRef(
    ({ className, variant = 'primary', size = 'md', pill = false, isLoading, children, ...props }, ref) => {
        const variants = {
            primary: 'btn-liquid-primary',
            secondary: 'bg-hover text-t1 border border-line hover:border-[var(--border-strong)]',
            outline: 'bg-transparent text-t2 hover:text-t1 border border-line hover:bg-hover',
            ghost: 'bg-transparent text-t2 hover:text-t1 hover:bg-hover border border-transparent',
            danger: 'bg-[#E11D48] hover:bg-[#F43F5E] text-white border border-white/15 shadow-sm',
        };

        const sizes = {
            sm: 'h-8 px-3 text-xs gap-1.5',
            md: 'h-10 px-4 text-sm gap-2',
            lg: 'h-11 px-5 text-sm font-semibold gap-2',
            icon: 'h-9 w-9 p-0 flex items-center justify-center',
        };

        return (
            <button
                ref={ref}
                className={cn(
                    'inline-flex items-center justify-center font-medium transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.97] cursor-pointer whitespace-nowrap',
                    pill ? 'rounded-full' : 'rounded-xl',
                    variants[variant],
                    sizes[size],
                    className,
                )}
                disabled={isLoading || props.disabled}
                {...props}
            >
                {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {children}
            </button>
        );
    },
);

Button.displayName = 'Button';
export default Button;
