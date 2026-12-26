import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, getDataMode, setDataMode as persistDataMode } from '../api/client';
import { formatCurrency as fmtCurrency } from '../utils/format';
import { AppContext } from './useApp';
import { ToastContainer } from '../components/ui/Toast';
import { ExpenseDrawer } from '../components/ExpenseDrawer';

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
    const [bootLoading, setBootLoading] = useState(true);
    const [bootError, setBootError] = useState(null);
    const [dataMode, setDataModeState] = useState(() => getDataMode());
    const [dataVersion, setDataVersion] = useState(0);
    const [toasts, setToasts] = useState([]);
    const [drawerState, setDrawerState] = useState({ open: false, initialData: null });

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
        setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 3200);
    }, []);

    const dismissToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);

    const loadBootstrap = useCallback(async () => {
        try {
            setBootLoading(true);
            setBootError(null);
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

    const switchDataMode = useCallback(
        async (nextMode) => {
            const clean = nextMode === 'demo' ? 'demo' : 'live';
            if (clean === dataMode) return;
            persistDataMode(clean);
            setDataModeState(clean);
            await loadBootstrap();
            bumpData();
            notify(
                clean === 'demo'
                    ? 'Switched to Sample Demo workspace (isolated from your Live data)'
                    : 'Switched to Live Data workspace',
                'info',
            );
        },
        [dataMode, loadBootstrap, bumpData, notify],
    );

    const toggleDataMode = useCallback(
        () => switchDataMode(dataMode === 'demo' ? 'live' : 'demo'),
        [dataMode, switchDataMode],
    );

    const value = useMemo(
        () => ({
            categories,
            categoryGroups,
            categoryMap,
            groupedSelectOptions,
            recurringItems,
            settings,
            dataMode,
            isDemoMode: dataMode === 'demo',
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
            categories,
            categoryGroups,
            categoryMap,
            groupedSelectOptions,
            recurringItems,
            settings,
            dataMode,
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
            <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </AppContext.Provider>
    );
};
