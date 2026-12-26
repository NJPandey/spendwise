import React from 'react';
import { cn } from '../../utils/cn';

const Card = ({ className, interactive = false, children, ...props }) => (
    <div
        className={cn('rounded-2xl liquid-card', interactive && 'liquid-card-interactive', className)}
        {...props}
    >
        {children}
    </div>
);

export default Card;
