import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Card from '../components/ui/Card';

const NotFound = () => {
    const { pathname } = useLocation();

    return (
        <div className="py-16 flex items-center justify-center animate-fade-up">
            <Card className="max-w-md w-full p-8 text-center space-y-5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--surface-active)] text-accent flex items-center justify-center mx-auto">
                    <Compass className="w-6 h-6" />
                </div>
                <div>
                    <h1 className="text-xl font-bold font-display text-t1">Page not found</h1>
                    <p className="text-sm text-t2 mt-1">
                        We couldn’t find <code className="px-1.5 py-0.5 rounded bg-field border border-line text-xs text-t1">{pathname}</code>.
                    </p>
                </div>
                <Link
                    to="/"
                    className="inline-flex items-center justify-center h-10 px-5 rounded-full text-sm font-semibold btn-liquid-primary transition-all"
                >
                    Back to Overview
                </Link>
                <div className="flex items-center justify-center gap-4 pt-2 border-t border-line text-xs text-t2">
                    <Link to="/planner" className="hover:text-t1 hover:underline">Budgets</Link>
                    <Link to="/expenses" className="hover:text-t1 hover:underline">Timeline</Link>
                    <Link to="/settings" className="hover:text-t1 hover:underline">Settings</Link>
                </div>
            </Card>
        </div>
    );
};

export default NotFound;
