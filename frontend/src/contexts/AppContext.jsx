import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setDataMode as persistDataMode } from '../api/client';
import { formatCurrency as fmtCurrency } from '../utils/format';
import { AppContext } from './useApp';
import { ToastContainer } from '../components/ui/Toast';
import { ExpenseDrawer } from '../components/ExpenseDrawer';
import { AuthModal } from '../components/AuthModal';

const THEME_CACHE_KEY = 'spendwise_theme';

const getCachedTheme = () => {
    try {
        return localStorage.getItem(THEME_CACHE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
        return 'dark';
    }
};

export const AppProvider = ({ children }) => {
    const [categories, setCategories] = useState([]);
    const [categoryGroups, setCategoryGroups] = useState([]);
    const [recurringItems, setRecurringItems] = useState([]);
    const [settings, setSettings] = useState({
        currency: 'INR',
        theme: getCachedTheme(),
        defaultMonthlyIncome: 0,
        targetSavingsRate: 20,
    });
    const [user, setUser] = useState(null);
    const [authModal, setAuthModal] = useState({ open: false, mode: 'signin' });
    const [bootLoading, setBootLoading] = useState(true);
    const [bootError, setBootError] = useState(null);
    const [dataVersion, setDataVersion] = useState(0);
    const [toasts, setToasts] = useState([]);
    const [drawerState, setDrawerState] = useState({ open: false, initialData: null });

    const isAuthenticated = Boolean(user);
    // Test walkthrough is enabled by default ONLY when not signed in
    const isDemoMode = !isAuthenticated;
    const dataMode = isAuthenticated ? 'live' : 'demo';

    // Apply theme attribute to document root
    useEffect(() => {
        const theme = settings.theme === 'light' ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        try {
            localStorage.setItem(THEME_CACHE_KEY, theme);
        } catch {
            // ignore
        }
    }, [settings.theme]);

    const openExpenseDrawer = useCallback((initialData = null) => {
        setDrawerState({ open: true, initialData });
    }, []);

    const closeExpenseDrawer = useCallback(() => {
        setDrawerState({ open: false, initialData: null });
    }, []);

    const notify = useCallback((message, type = 'success') => {
        const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const duration = type === 'error' ? 6000 : 3200;
        setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
    }, []);

    const dismissToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);

    const loadBootstrap = useCallback(async () => {
        try {
            setBootLoading(true);
            setBootError(null);
            // Check active session first so server/local adapter routes to the right workspace
            let activeUser = null;
            try {
                const meRes = await api.auth.me();
                activeUser = meRes.data?.authenticated ? meRes.data.user : null;
            } catch {
                activeUser = null;
            }
            setUser(activeUser);
            persistDataMode(activeUser ? 'live' : 'demo');

            const [catRes, setRes, recRes] = await Promise.all([
                api.categories.list(),
                api.settings.get(),
                api.recurring.list(),
            ]);
            setCategories(catRes.data.categories);
            setCategoryGroups(catRes.data.groups);
            setSettings(setRes.data);
            setRecurringItems(recRes.data);
        } catch (err) {
            setBootError(err.message || 'Could not reach the SpendWise backend API.');
        } finally {
            setBootLoading(false);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) loadBootstrap();
        });
        return () => {
            cancelled = true;
        };
    }, [loadBootstrap]);

    const refreshCategories = useCallback(async () => {
        const res = await api.categories.list();
        setCategories(res.data.categories);
        setCategoryGroups(res.data.groups);
        bumpData();
    }, [bumpData]);

    const refreshRecurring = useCallback(async () => {
        const res = await api.recurring.list();
        setRecurringItems(res.data);
        bumpData();
    }, [bumpData]);

    const updateSettings = useCallback(
        async (patch, showToast = true) => {
            const res = await api.settings.update(patch);
            setSettings(res.data);
            bumpData();
            if (showToast) notify('Preferences saved');
            return res.data;
        },
        [bumpData, notify],
    );

    const toggleTheme = useCallback(async () => {
        const next = settings.theme === 'light' ? 'dark' : 'light';
        setSettings((prev) => ({ ...prev, theme: next }));
        try {
            await api.settings.update({ theme: next });
        } catch {
            // keep local preference applied
        }
    }, [settings.theme]);

    const categoryMap = useMemo(() => {
        const map = new Map();
        for (const c of categories) map.set(c.id, c);
        return map;
    }, [categories]);

    const groupedSelectOptions = useMemo(
        () =>
            categoryGroups
                .filter((g) => g.categories.length > 0)
                .map((g) => ({
                    label: g.label,
                    options: g.categories.map((c) => ({ value: c.id, label: c.label })),
                })),
        [categoryGroups],
    );

    const formatCurrency = useCallback(
        (amount) => fmtCurrency(amount, settings.currency),
        [settings.currency],
    );

    const openAuthModal = useCallback((mode = 'signin') => {
        setAuthModal({ open: true, mode });
    }, []);

    const closeAuthModal = useCallback(() => {
        setAuthModal((p) => ({ ...p, open: false }));
    }, []);

    const signUp = useCallback(
        async (payload) => {
            const res = await api.auth.signup(payload);
            setUser(res.data.user);
            persistDataMode('live');
            await loadBootstrap();
            bumpData();
            notify(`Welcome to SpendWise, ${res.data.user.name}! Your private tracker is ready.`);
            return res.data.user;
        },
        [loadBootstrap, bumpData, notify],
    );

    const signIn = useCallback(
        async (payload) => {
            const res = await api.auth.signin(payload);
            setUser(res.data.user);
            persistDataMode('live');
            await loadBootstrap();
            bumpData();
            notify(`Signed in as ${res.data.user.name}`);
            return res.data.user;
        },
        [loadBootstrap, bumpData, notify],
    );

    const signOut = useCallback(async () => {
        try {
            await api.auth.signout();
        } catch {
            // ignore network error during signout
        }
        setUser(null);
        persistDataMode('demo');
        await loadBootstrap();
        bumpData();
        notify('Signed out. Viewing Test Walkthrough.', 'info');
    }, [loadBootstrap, bumpData, notify]);

    const switchDataMode = useCallback(async () => {
        if (!isAuthenticated) openAuthModal('signin');
    }, [isAuthenticated, openAuthModal]);

    const toggleDataMode = switchDataMode;

    const value = useMemo(
        () => ({
            user,
            setUser,
            isAuthenticated,
            openAuthModal,
            closeAuthModal,
            signUp,
            signIn,
            signOut,
            categories,
            categoryGroups,
            categoryMap,
            groupedSelectOptions,
            recurringItems,
            settings,
            dataMode,
            isDemoMode,
            switchDataMode,
            toggleDataMode,
            bootLoading,
            bootError,
            dataVersion,
            bumpData,
            reloadAll: async () => {
                await loadBootstrap();
                bumpData();
            },
            refreshCategories,
            refreshRecurring,
            updateSettings,
            toggleTheme,
            formatCurrency,
            notify,
            openExpenseDrawer,
            closeExpenseDrawer,
        }),
        [
            user,
            isAuthenticated,
            openAuthModal,
            closeAuthModal,
            signUp,
            signIn,
            signOut,
            categories,
            categoryGroups,
            categoryMap,
            groupedSelectOptions,
            recurringItems,
            settings,
            dataMode,
            isDemoMode,
            switchDataMode,
            toggleDataMode,
            bootLoading,
            bootError,
            dataVersion,
            bumpData,
            loadBootstrap,
            refreshCategories,
            refreshRecurring,
            updateSettings,
            toggleTheme,
            formatCurrency,
            notify,
            openExpenseDrawer,
            closeExpenseDrawer,
        ],
    );

    return (
        <AppContext.Provider value={value}>
            {children}
            <ExpenseDrawer
                open={drawerState.open}
                initialData={drawerState.initialData}
                onClose={closeExpenseDrawer}
            />
            <AuthModal
                key={`${authModal.open}-${authModal.mode}`}
                open={authModal.open}
                initialMode={authModal.mode}
                onClose={closeAuthModal}
            />
            <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </AppContext.Provider>
    );
};
