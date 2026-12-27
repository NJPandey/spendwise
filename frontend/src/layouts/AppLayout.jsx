import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
    LayoutGrid,
    PieChart,
    CalendarRange,
    CalendarClock,
    Sparkles,
    Users,
    PartyPopper,
    Settings,
    Plus,
    Sun,
    Moon,
    RefreshCw,
    AlertTriangle,
    Wallet,
    FlaskConical,
    LogIn,
    LogOut,
    UserPlus,
    ShieldCheck,
    MoreHorizontal,
    X,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { useApp } from '../contexts/useApp';
import Button from '../components/ui/Button';
import NotificationCenter from '../components/NotificationCenter';

const PRIMARY_NAV = [
    { icon: LayoutGrid, label: 'Overview', path: '/' },
    { icon: PieChart, label: 'Budgets', path: '/planner' },
    { icon: CalendarRange, label: 'Forecast', path: '/future' },
    { icon: Users, label: 'Splitwise', path: '/splits' },
    { icon: PartyPopper, label: 'Events', path: '/events' },
    { icon: CalendarClock, label: 'Timeline', path: '/expenses' },
    { icon: Sparkles, label: 'Insights', path: '/insights' },
];

const MOBILE_NAV_LEFT = [PRIMARY_NAV[0], PRIMARY_NAV[1]]; // Overview, Budgets
const MOBILE_NAV_RIGHT_LINK = PRIMARY_NAV[3]; // Splitwise
const MOBILE_MORE_LINKS = [
    PRIMARY_NAV[2], // Forecast
    PRIMARY_NAV[4], // Events
    PRIMARY_NAV[5], // Timeline
    PRIMARY_NAV[6], // Insights
    { icon: Settings, label: 'Settings', path: '/settings' },
];

const isRouteActive = (pathname, path) =>
    path === '/'
        ? pathname === '/'
        : pathname.startsWith(path) || (path === '/expenses' && (pathname.startsWith('/edit') || pathname.startsWith('/add')));

const AppLayout = () => {
    const location = useLocation();
    const [moreOpen, setMoreOpen] = useState(false);
    const {
        settings,
        toggleTheme,
        user,
        isAuthenticated,
        openAuthModal,
        signOut,
        bootLoading,
        bootError,
        reloadAll,
        openExpenseDrawer,
    } = useApp();
    const isLight = settings.theme === 'light';
    const isMoreRouteActive = MOBILE_MORE_LINKS.some((item) => isRouteActive(location.pathname, item.path));
    const initials = user?.name
        ? user.name
              .split(' ')
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0].toUpperCase())
              .join('')
        : 'U';

    useEffect(() => {
        if (!moreOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') setMoreOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [moreOpen]);

    return (
        <div className="min-h-screen w-full overflow-x-clip flex pb-[calc(env(safe-area-inset-bottom)+5.5rem)] md:pb-0">
            {/* Skip to main content link for keyboard & screen-reader users */}
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[150] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-teal-600 focus:text-white focus:text-sm focus:font-semibold focus:shadow-lg"
            >
                Skip to main content
            </a>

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

                <nav aria-label="Primary" className="space-y-1 flex-1">
                    {PRIMARY_NAV.map((item) => {
                        const active = isRouteActive(location.pathname, item.path);
                        return (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                aria-current={active ? 'page' : undefined}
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
                                <item.icon className={cn('w-4.5 h-4.5 shrink-0', active ? 'text-accent' : 'text-t3')} />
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
                        aria-current={location.pathname.startsWith('/settings') ? 'page' : undefined}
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
                {/* Sticky Frosted Header Bar */}
                <header className="sticky top-0 h-14 px-3 sm:px-6 lg:px-10 liquid-rail border-b flex items-center justify-between gap-2 z-30 w-full">
                    <div className="flex items-center gap-2 md:hidden shrink-0">
                        <div className="h-8 w-8 rounded-xl btn-liquid-primary flex items-center justify-center">
                            <Wallet className="w-4 h-4 text-white" />
                        </div>
                        <span className="font-bold font-display text-sm text-t1">SpendWise</span>
                    </div>
                    <div className="hidden md:flex items-center gap-3">
                        <div className="flex items-center gap-2 text-xs text-t3">
                            <span
                                className={cn(
                                    'w-2 h-2 rounded-full',
                                    !isAuthenticated
                                        ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                                        : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.65)]',
                                )}
                            />
                            <span>
                                {!isAuthenticated
                                    ? 'Demo Mode · Sign in for your private tracker'
                                    : import.meta.env.VITE_DEMO_MODE === 'true'
                                      ? 'Private Workspace · Saved in Browser'
                                      : 'Private Workspace · Personal Database'}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {!isAuthenticated ? (
                            <>
                                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold">
                                    <FlaskConical className="w-3 h-3" />
                                    Demo Mode
                                </span>
                                <Button pill variant="outline" size="sm" onClick={() => openAuthModal('signin')}>
                                    <LogIn className="w-3.5 h-3.5" />
                                    Sign In
                                </Button>
                                <Button pill size="sm" onClick={() => openAuthModal('signup')} className="hidden sm:inline-flex">
                                    <UserPlus className="w-3.5 h-3.5" />
                                    Sign Up
                                </Button>
                            </>
                        ) : (
                            <div className="inline-flex items-center gap-1.5">
                                <NavLink
                                    to="/settings?tab=account"
                                    className="inline-flex items-center gap-2 pl-1 pr-2 sm:pr-2.5 py-1 rounded-full border border-line bg-field hover:bg-hover transition-colors"
                                    title={`Signed in as ${user.email}`}
                                >
                                    <span className="h-6 w-6 rounded-full btn-liquid-primary text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                                        {initials}
                                    </span>
                                    <span className="text-xs font-semibold text-t1 max-w-[100px] truncate hidden sm:inline">
                                        {user.name}
                                    </span>
                                </NavLink>
                                <button
                                    type="button"
                                    onClick={signOut}
                                    className="h-9 px-2.5 rounded-full border border-line bg-field hover:bg-hover text-t2 hover:text-t1 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                                    title="Sign out"
                                    aria-label="Sign out"
                                >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span className="hidden lg:inline">Sign Out</span>
                                </button>
                            </div>
                        )}

                        <NotificationCenter />
                    </div>
                </header>

                {!isAuthenticated && (
                    <div className="px-4 sm:px-6 lg:px-10 py-2 bg-amber-500/12 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
                        <span className="flex items-center gap-2 font-medium">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>
                                Exploring <strong>Demo Mode</strong> with sample data. Sign in or create a free account for your private tracker.
                            </span>
                        </span>
                        <button
                            type="button"
                            onClick={() => openAuthModal('signup')}
                            className="font-semibold underline underline-offset-2 hover:opacity-80 cursor-pointer shrink-0"
                        >
                            Create Free Account
                        </button>
                    </div>
                )}

                <main
                    id="main-content"
                    tabIndex={-1}
                    className="flex-1 min-w-0 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 overflow-x-clip focus:outline-none"
                >
                    {bootLoading ? (
                        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3 text-t3">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-line border-t-teal-500" />
                            <p className="text-xs">Opening SpendWise...</p>
                        </div>
                    ) : bootError ? (
                        <div className="max-w-md mx-auto mt-16 liquid-card rounded-2xl p-7 text-center">
                            <AlertTriangle className="w-7 h-7 text-rose-500 mx-auto mb-3" />
                            <h2 className="text-base font-bold text-t1 mb-1">Unable to Load Data</h2>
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

            {/* Mobile "More" Bottom Sheet */}
            {moreOpen && (
                <div className="md:hidden fixed inset-0 z-50 flex items-end">
                    <div
                        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm animate-fade-in"
                        onClick={() => setMoreOpen(false)}
                        aria-hidden="true"
                    />
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="More navigation"
                        className="relative w-full rounded-t-3xl liquid-panel border-b-0 p-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] animate-drawer-bottom"
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-base font-bold font-display text-t1">More</h2>
                            <button
                                type="button"
                                onClick={() => setMoreOpen(false)}
                                className="h-10 w-10 rounded-xl border border-line bg-field hover:bg-hover flex items-center justify-center text-t2 cursor-pointer"
                                aria-label="Close menu"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 mb-4">
                            {MOBILE_MORE_LINKS.map((item) => {
                                const active = isRouteActive(location.pathname, item.path);
                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        aria-current={active ? 'page' : undefined}
                                        onClick={() => setMoreOpen(false)}
                                        className={cn(
                                            'flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors min-h-12',
                                            active
                                                ? 'bg-[var(--surface-active)] border-teal-500/40 text-t1 font-semibold'
                                                : 'bg-field border-line text-t2 hover:text-t1 hover:bg-hover',
                                        )}
                                    >
                                        <item.icon className={cn('w-4.5 h-4.5 shrink-0', active ? 'text-accent' : 'text-t3')} />
                                        <span className="text-sm">{item.label}</span>
                                    </NavLink>
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-2.5 pt-3 border-t border-line">
                            <button
                                type="button"
                                onClick={() => {
                                    toggleTheme();
                                    setMoreOpen(false);
                                }}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border border-line bg-field hover:bg-hover text-sm font-medium text-t1 cursor-pointer min-h-11"
                            >
                                {isLight ? <Moon className="w-4 h-4 text-t3" /> : <Sun className="w-4 h-4 text-t3" />}
                                {isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
                            </button>
                            {!isAuthenticated && (
                                <Button
                                    pill
                                    size="md"
                                    onClick={() => {
                                        setMoreOpen(false);
                                        openAuthModal('signup');
                                    }}
                                >
                                    <UserPlus className="w-4 h-4" />
                                    Sign Up
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Mobile Floating Liquid Bottom Bar */}
            <nav
                aria-label="Mobile navigation"
                className="md:hidden fixed bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] left-3 right-3 h-16 rounded-2xl liquid-panel grid grid-cols-5 items-center px-1 z-40"
            >
                {MOBILE_NAV_LEFT.map((item) => {
                    const active = isRouteActive(location.pathname, item.path);
                    return (
                        <NavLink
                            key={item.path}
                            to={item.path}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                                'flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-11 transition-colors',
                                active ? 'text-accent' : 'text-t3',
                            )}
                        >
                            <item.icon className="w-4.5 h-4.5" />
                            <span className="text-[11px] font-medium">{item.label}</span>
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

                <NavLink
                    to={MOBILE_NAV_RIGHT_LINK.path}
                    aria-current={isRouteActive(location.pathname, MOBILE_NAV_RIGHT_LINK.path) ? 'page' : undefined}
                    className={cn(
                        'flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-11 transition-colors',
                        isRouteActive(location.pathname, MOBILE_NAV_RIGHT_LINK.path) ? 'text-accent' : 'text-t3',
                    )}
                >
                    <MOBILE_NAV_RIGHT_LINK.icon className="w-4.5 h-4.5" />
                    <span className="text-[11px] font-medium">{MOBILE_NAV_RIGHT_LINK.label}</span>
                </NavLink>

                <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-expanded={moreOpen}
                    aria-label="More navigation options"
                    className={cn(
                        'flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-11 transition-colors cursor-pointer',
                        moreOpen || isMoreRouteActive ? 'text-accent' : 'text-t3',
                    )}
                >
                    <MoreHorizontal className="w-4.5 h-4.5" />
                    <span className="text-[11px] font-medium">More</span>
                </button>
            </nav>
        </div>
    );
};

export default AppLayout;
