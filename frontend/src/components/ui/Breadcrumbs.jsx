import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '../../utils/cn';

const Breadcrumbs = ({ items = [], className }) => {
    if (items.length === 0) return null;
    return (
        <nav aria-label="Breadcrumb" className={cn('flex items-center gap-1.5 text-xs text-t3', className)}>
            {items.map((item, idx) => {
                const isLast = idx === items.length - 1;
                return (
                    <React.Fragment key={item.label}>
                        {idx > 0 && <ChevronRight className="w-3 h-3 opacity-60 shrink-0" />}
                        {item.to && !isLast ? (
                            <Link to={item.to} className="hover:text-t1 transition-colors truncate">
                                {item.label}
                            </Link>
                        ) : (
                            <span className={cn(isLast ? 'text-t2 font-medium' : 'text-t3', 'truncate')}>
                                {item.label}
                            </span>
                        )}
                    </React.Fragment>
                );
            })}
        </nav>
    );
};

export default Breadcrumbs;
