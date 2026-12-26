import React from 'react';
import { CategoryIcon } from './CategoryIcon';
import { cn } from '../utils/cn';

/**
 * Spendee-inspired rich glossy squircle category emblem.
 * Uses multi-layer jewel gradient + inner top specular highlight for crisp Retina visuals.
 */
const CategoryBadge = ({ icon, color = '#0D9488', size = 'md', className }) => {
    const sizes = {
        xs: { box: 'w-7 h-7 rounded-lg', ic: 'w-3.5 h-3.5' },
        sm: { box: 'w-9 h-9 rounded-xl', ic: 'w-4 h-4' },
        md: { box: 'w-11 h-11 rounded-2xl', ic: 'w-5 h-5' },
        lg: { box: 'w-13 h-13 rounded-2xl', ic: 'w-6 h-6' },
    };
    const sz = sizes[size] || sizes.md;

    return (
        <div
            className={cn(
                'relative flex items-center justify-center shrink-0 overflow-hidden shadow-sm',
                sz.box,
                className,
            )}
            style={{
                background: `linear-gradient(145deg, ${color}ee 0%, ${color}bb 100%)`,
                boxShadow: `inset 0 1px 1px rgba(255,255,255,0.42), 0 6px 16px -6px ${color}88`,
            }}
        >
            <div
                className="absolute inset-x-0 top-0 h-1/2 pointer-events-none"
                style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, transparent 100%)' }}
            />
            <CategoryIcon name={icon} className={cn(sz.ic, 'relative z-10 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]')} />
        </div>
    );
};

export default CategoryBadge;
