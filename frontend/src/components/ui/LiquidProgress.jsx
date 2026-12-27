import React from 'react';
import { cn } from '../../utils/cn';

/**
 * Animated Liquid Fill Gauge (Spendee clarity + liquid glass polish)
 */
const LiquidProgress = ({ value = 0, tone = 'brand', height = 'h-2.5', showWave = false, className, 'aria-label': ariaLabel }) => {
    const rawPct = Math.max(0, Number.isFinite(value) ? value : 0);
    const barPct = Math.min(100, rawPct);
    const roundedPct = Math.round(rawPct);

    const gradients = {
        brand: 'from-teal-500 via-cyan-400 to-blue-500',
        positive: 'from-emerald-500 to-teal-400',
        caution: 'from-amber-500 to-orange-400',
        alert: 'from-rose-500 to-pink-500',
    };

    if (showWave) {
        return (
            <div
                role="progressbar"
                aria-valuenow={roundedPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={ariaLabel || `${roundedPct}% used`}
                className={cn(
                    'relative w-full h-14 rounded-2xl overflow-hidden border border-line bg-field',
                    className,
                )}
            >
                <div
                    className="absolute inset-y-0 left-0 transition-all duration-700 ease-out overflow-hidden"
                    style={{ width: `${barPct}%` }}
                >
                    <div className={cn('absolute inset-0 bg-gradient-to-r opacity-90', gradients[tone] || gradients.brand)} />
                    <svg
                        viewBox="0 0 200 20"
                        preserveAspectRatio="none"
                        className="absolute top-0 left-0 w-[200%] h-3 opacity-35 animate-wave"
                    >
                        <path
                            d="M0 10 Q 25 0, 50 10 T 100 10 T 150 10 T 200 10 L 200 0 L 0 0 Z"
                            fill="#ffffff"
                        />
                    </svg>
                </div>
                <div className="absolute inset-0 flex items-center justify-between px-3 pointer-events-none">
                    <span className="text-[11px] font-semibold text-white bg-slate-950/45 backdrop-blur-sm px-2.5 py-0.5 rounded-full tabular-nums">
                        {roundedPct}% used
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div
            role="progressbar"
            aria-valuenow={roundedPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={ariaLabel || `${roundedPct}%`}
            className={cn('w-full rounded-full overflow-hidden bg-field border border-line/50', height, className)}
        >
            <div
                className={cn(
                    'h-full rounded-full bg-gradient-to-r transition-all duration-500 ease-out',
                    gradients[tone] || gradients.brand,
                )}
                style={{ width: `${barPct}%` }}
            />
        </div>
    );
};

export default LiquidProgress;
