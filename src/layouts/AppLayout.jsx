import React from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
    LayoutGrid,
    PieChart,
    CalendarClock,
    Sparkles,
    Settings,
    Plus,
    Sun,
    Moon,
    RefreshCw,
    AlertTriangle,
    Wallet,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { useApp } from '../contexts/useApp';
import Button from '../components/ui/Button';
import NotificationCenter from '../components/NotificationCenter';

const PRIMARY_NAV = [
    { icon: LayoutGrid, label: 'Overview', path: '/' },
    { icon: PieChart, label: 'Budgets', path: '/planner' },
    { icon: CalendarClock, label: 'Timeline', path: '/expenses' },
    { icon: Sparkles, label: 'Insights', path: '/insights' },
];

const isRouteActive = (pathname, path) =>
    path === '/'
        ? pathname === '/'
        : pathname.startsWith(path) || (path === '/expenses' && (pathname.startsWith('/edit') || pathname.startsWith('/add')));

const AppLayout = () => {
    const location = useLocation();
    const { settings, toggleTheme, bootLoading, bootError, reloadAll, openExpenseDrawer } = useApp();
    const isLight = settings.theme === 'light';

    return (
        <div className="min-h-screen w-full overflow-x-clip flex pb-24 md:pb-0">
            {/* Desktop Frosted Liquid Rail */}
            <aside className="hidden md:flex w-64 flex-col fixed inset-y-0 left-0 liquid-rail border-r px-4 py-6 z-40">
                <div className="flex items-center gap-3 px-2 mb-7">
                    <div className="h-9 w-9 rounded-2xl btn-liquid-primary flex items-center justify-center shrink-0">
                        <Wallet className="w-4.5 h-4.5 text-white" />
                    </div>
                    <div>
                        <span className="text-base font-bold font-display text-t1 block leading-tight">SpendWise</span>
                        <span className="text-[11px] text-t3">Smart Money</span>
                    </div>
                </div>

                <Button
                    pill
                    size="lg"
                    onClick={() => openExpenseDrawer(null)}
                    className="w-full justify-center mb-6"
                >
                    <Plus className="w-4 h-4" />
                    Add Expense
                </Button>

                <nav className="space-y-1 flex-1">
                    {PRIMARY_NAV.map((item) => {
                        const active = isRouteActive(location.pathname, item.path);
                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                className={cn(
                                    'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 relative',
                                    active
                                        ? 'bg-[var(--surface-active)] text-t1 font-semibold'
                                        : 'text-t2 hover:text-t1 hover:bg-hover',
                                )}
                            >
                                {active && (
                                    <span className="w-1 h-5 rounded-full bg-gradient-to-b from-teal-400 to-blue-500 absolute left-0" />
                                )}
                                <item.icon className={cn('w-4.5 h-4.5 shrink-0', active ? 'text-teal-500' : 'text-t3')} />
                                {item.label}
                            </NavLink>
                        );
                    })}
                </nav>

                <div className="pt-4 border-t border-line space-y-1.5">
                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-sm text-t2 hover:text-t1 hover:bg-hover transition-colors cursor-pointer"
                    >
                        <span className="flex items-center gap-3">
                            {isLight ? <Moon className="w-4 h-4 text-t3" /> : <Sun className="w-4 h-4 text-t3" />}
                            {isLight ? 'Dark mode' : 'Light mode'}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-field border border-line text-t3">
                            {isLight ? 'Light' : 'Dark'}
                        </span>
                    </button>

                    <NavLink
                        to="/settings"
                        className={cn(
                            'flex items-center gap-3 px-3.5 py-2 rounded-xl text-sm transition-colors',
                            location.pathname.startsWith('/settings')
                                ? 'bg-[var(--surface-active)] text-t1 font-semibold'
                                : 'text-t2 hover:text-t1 hover:bg-hover',
                        )}
                    >
                        <Settings className="w-4 h-4 shrink-0 text-t3" />
                        Settings
                    </NavLink>
                </div>
            </aside>

            {/* Right Content Wrapper */}
            <div className="flex-1 md:ml-64 flex flex-col min-w-0 w-full max-w-full">
                {/* Sticky Frosted Header Bar (Mobile + Desktop utilities) */}
                <header className="sticky top-0 h-14 px-4 sm:px-6 lg:px-10 liquid-rail border-b flex items-center justify-between z-30 w-full">
                    <div className="flex items-center gap-2.5 md:hidden">
                        <div className="h-7 w-7 rounded-xl btn-liquid-primary flex items-center justify-center">
                            <Wallet className="w-3.5 h-3.5 text-white" />
                        </div>
                        <span className="font-bold font-display text-sm text-t1">SpendWise</span>
                    </div>
                    <div className="hidden md:flex items-center gap-2 text-xs text-t3">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]" />
                        <span>
                            {import.meta.env.VITE_DEMO_MODE === 'true'
                                ? 'Live Demo · Saved in Browser'
                                : 'Synced locally · SQLite'}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="md:hidden h-9 w-9 rounded-xl border border-line bg-field hover:bg-hover flex items-center justify-center text-t2 hover:text-t1 cursor-pointer"
                            aria-label="Toggle theme"
                        >
                            {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                        </button>
                        <NotificationCenter />
                        <NavLink
                            to="/settings"
                            className="md:hidden h-9 w-9 rounded-xl border border-line bg-field hover:bg-hover flex items-center justify-center text-t2 hover:text-t1"
                            aria-label="Settings"
                        >
                            <Settings className="w-4 h-4" />
                        </NavLink>
                    </div>
                </header>

                <main className="flex-1 min-w-0 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 overflow-x-clip">
                    {bootLoading ? (
                        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-t3">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-line border-t-teal-500" />
                            <p className="text-xs">Opening SpendWise...</p>
                        </div>
                    ) : bootError ? (
                        <div className="max-w-md mx-auto mt-16 liquid-card rounded-2xl p-7 text-center">
                            <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto mb-3" />
                            <h2 className="text-base font-bold text-t1 mb-1">Server Offline</h2>
                            <p className="text-xs text-t2 mb-5">{bootError}</p>
                            <Button pill size="sm" onClick={reloadAll}>
                                <RefreshCw className="w-3.5 h-3.5" />
                                Retry
                            </Button>
                        </div>
                    ) : (
                        <Outlet />
                    )}
                </main>
            </div>

            {/* Mobile Floating Liquid Bottom Bar */}
            <nav className="md:hidden fixed bottom-3 left-3 right-3 h-16 rounded-2xl liquid-panel grid grid-cols-5 items-center px-1 z-40">
                {PRIMARY_NAV.slice(0, 2).map((item) => {
                    const active = isRouteActive(location.pathname, item.path);
                    return (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={cn(
                                'flex flex-col items-center justify-center gap-0.5 py-1 transition-colors',
                                active ? 'text-teal-500' : 'text-t3',
                            )}
                        >
                            <item.icon className="w-4.5 h-4.5" />
                            <span className="text-[10px] font-medium">{item.label}</span>
                        </NavLink>
                    );
                })}

                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={() => openExpenseDrawer(null)}
                        className="w-12 h-12 -mt-4 rounded-2xl btn-liquid-primary flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                        aria-label="Add expense"
                    >
                        <Plus className="w-6 h-6 text-white" />
                    </button>
                </div>

                {PRIMARY_NAV.slice(2).map((item) => {
                    const active = isRouteActive(location.pathname, item.path);
                    return (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            className={cn(
                                'flex flex-col items-center justify-center gap-0.5 py-1 transition-colors',
                                active ? 'text-teal-500' : 'text-t3',
                            )}
                        >
                            <item.icon className="w-4.5 h-4.5" />
                            <span className="text-[10px] font-medium">{item.label}</span>
                        </NavLink>
                    );
                })}
            </nav>
        </div>
    );
};

export default AppLayout;
