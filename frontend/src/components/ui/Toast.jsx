import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '../../utils/cn';

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };
const ACCENTS = {
    success: 'text-emerald-500',
    error: 'text-rose-500',
    info: 'text-blue-500',
};

export const ToastContainer = ({ toasts, onDismiss }) => {
    if (toasts.length === 0) return null;
    return (
        <div
            aria-live="polite"
            aria-atomic="false"
            className="fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] md:bottom-6 right-4 z-[120] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
        >
            {toasts.map((t) => {
                const Icon = ICONS[t.type] || Info;
                return (
                    <div
                        key={t.id}
                        role={t.type === 'error' ? 'alert' : 'status'}
                        className="flex items-center gap-3 px-4 py-3 rounded-2xl liquid-panel animate-fade-up"
                    >
                        <Icon className={cn('w-5 h-5 shrink-0', ACCENTS[t.type] || ACCENTS.info)} />
                        <span className="text-sm font-medium text-t1 flex-1">{t.message}</span>
                        <button
                            type="button"
                            onClick={() => onDismiss(t.id)}
                            className="p-1.5 rounded-lg text-t3 hover:text-t1 hover:bg-hover cursor-pointer"
                            aria-label="Dismiss"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
};
