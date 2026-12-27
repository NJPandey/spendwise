import { CATEGORY_GROUPS, DEFAULT_CATEGORIES, GROUP_ORDER, normalizeCategoryId } from '../utils/constants';
import { getCurrentMonthKey, getTodayKey, shiftMonthKey } from '../utils/format';
import { createLocalCollabApi } from './localCollabAdapter';

const LIVE_STORAGE_KEY = 'spendwise_live_state_v3';
const DEMO_STORAGE_KEY = 'spendwise_demo_state_v3';
const DATA_MODE_KEY = 'spendwise_data_mode';
const AUTH_USERS_KEY = 'spendwise_auth_users_v1';
const AUTH_SESSION_KEY = 'spendwise_auth_session_v1';

function getLocalAuthUsers() {
    try {
        const raw = localStorage.getItem(AUTH_USERS_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

function saveLocalAuthUsers(users) {
    try {
        localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users));
    } catch {
        // ignore
    }
}

function getLocalSession() {
    try {
        const raw = localStorage.getItem(AUTH_SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.userId || !parsed?.token) return null;
        if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
            localStorage.removeItem(AUTH_SESSION_KEY);
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function saveLocalSession(session) {
    try {
        if (session) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
        else localStorage.removeItem(AUTH_SESSION_KEY);
    } catch {
        // ignore
    }
}

async function hashLocalPassword(password, salt) {
    const input = `${salt}:${password}`;
    if (globalThis.crypto?.subtle) {
        const buf = new TextEncoder().encode(input);
        const hash = await crypto.subtle.digest('SHA-256', buf);
        return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
}

const toLocalUserDto = (u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role || 'user',
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null,
});

export function getLocalDataMode() {
    const session = getLocalSession();
    if (session) return 'live';
    try {
        return localStorage.getItem(DATA_MODE_KEY) === 'live' ? 'live' : 'demo';
    } catch {
        return 'demo';
    }
}

export function setLocalDataMode(mode) {
    const clean = mode === 'demo' ? 'demo' : 'live';
    try {
        localStorage.setItem(DATA_MODE_KEY, clean);
    } catch {
        // ignore
    }
    return clean;
}

function getStorageKey() {
    const session = getLocalSession();
    if (session) return `spendwise_user_state_${session.userId}`;
    return DEMO_STORAGE_KEY;
}

const WALLET_META = [
    { id: 'upi', label: 'UPI', accent: '#0D9488' },
    { id: 'card', label: 'Card', accent: '#2563EB' },
    { id: 'netbanking', label: 'Bank', accent: '#4F46E5' },
    { id: 'cash', label: 'Cash', accent: '#D97706' },
    { id: 'wallet', label: 'E-Wallet', accent: '#E11D48' },
];

const LOCALE_MAP = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB' };
const money = (amount, currency = 'INR') =>
    new Intl.NumberFormat(LOCALE_MAP[currency] || 'en-IN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
    }).format(Math.round(Number(amount) || 0));

const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
const round2 = (n) => Math.round(n * 100) / 100;

function daysInMonth(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function clampDay(monthKey, day) {
    const max = daysInMonth(monthKey);
    return `${monthKey}-${String(Math.max(1, Math.min(max, Math.round(day)))).padStart(2, '0')}`;
}

function createInitialState(withDemo = true) {
    const now = new Date();
    const cur = getCurrentMonthKey(now);
    const prev = shiftMonthKey(cur, -1);
    const twoBack = shiftMonthKey(cur, -2);
    const todayDay = Math.max(1, now.getDate());
    const iso = now.toISOString();

    const state = {
        customCategories: [],
        settings: {
            currency: 'INR',
            theme: 'dark',
            defaultMonthlyIncome: withDemo ? 120000 : 0,
            targetSavingsRate: withDemo ? 22 : 20,
        },
        expenses: [],
        plans: {},
        recurringItems: [],
        futureExpenses: [],
    };

    if (!withDemo) return state;

    state.plans[cur] = {
        monthKey: cur,
        income: 120000,
        savingsTarget: 26000,
        notes: 'Interactive browser-local demo',
        budgets: {
            housing: 28000, groceries: 10000, utilities: 5500, transport: 5000,
            healthcare: 3000, insurance: 2500, dining: 7500, shopping: 8000,
            entertainment: 4000, subscriptions: 2000, personal_care: 3500,
            travel: 5000, savings: 12000, investments: 16000,
        },
        plannedItems: [],
    };
    state.plans[prev] = {
        monthKey: prev,
        income: 120000,
        savingsTarget: 24000,
        notes: '',
        budgets: { housing: 28000, groceries: 10000, utilities: 5500, dining: 8000, shopping: 9000, investments: 16000, savings: 10000 },
        plannedItems: [],
    };

    const recTemplates = [
        ['Apartment Rent', 28000, 'housing', 1, 'netbanking'],
        ['Nifty 50 Index SIP', 16000, 'investments', 5, 'netbanking'],
        ['Fiber Broadband', 999, 'utilities', 10, 'upi'],
        ['Health Insurance', 2500, 'insurance', 15, 'card'],
        ['Streaming & Cloud Bundle', 1499, 'subscriptions', 18, 'card'],
    ];
    for (const [title, amount, category, dayOfMonth, paymentMode] of recTemplates) {
        const id = uid();
        state.recurringItems.push({ id, title, amount, category, dayOfMonth, paymentMode, notes: '', isActive: true, createdAt: iso, updatedAt: iso });
        state.plans[cur].plannedItems.push({
            id: uid(),
            monthKey: cur,
            title,
            amount,
            category,
            dueDate: clampDay(cur, dayOfMonth),
            isRecurring: true,
            recurringTemplateId: id,
            completed: dayOfMonth < todayDay,
            linkedExpenseId: null,
            notes: '',
            createdAt: iso,
            updatedAt: iso,
        });
    }

    const addExp = (title, amount, category, paymentMode, date, isFixed = false, notes = '') => {
        state.expenses.push({ id: uid(), title, amount, category, paymentMode, date, isFixed, notes, plannedItemId: null, createdAt: iso, updatedAt: iso });
    };

    addExp('Apartment Rent', 28000, 'housing', 'netbanking', clampDay(cur, 1), true, 'Monthly flat rent');
    addExp('Nifty 50 Index SIP', 16000, 'investments', 'netbanking', clampDay(cur, 2), true, 'Auto-debit');
    addExp('Emergency Reserve Transfer', 12000, 'savings', 'netbanking', clampDay(cur, 3), true, 'High-yield savings');
    addExp('Fresh Market Groceries', 3450, 'groceries', 'upi', clampDay(cur, Math.max(1, todayDay - 10)));
    addExp('Metro & Cab Commute', 1250, 'transport', 'wallet', clampDay(cur, Math.max(1, todayDay - 9)));
    addExp('Fiber Broadband & Mobile', 1598, 'utilities', 'upi', clampDay(cur, Math.max(1, todayDay - 8)), true);
    addExp('Specialty Coffee & Brunch', 1180, 'dining', 'card', clampDay(cur, Math.max(1, todayDay - 7)));
    addExp('Running Shoes & Tees', 6490, 'shopping', 'card', clampDay(cur, Math.max(1, todayDay - 5)));
    addExp('Electricity Bill', 2840, 'utilities', 'upi', clampDay(cur, Math.max(1, todayDay - 4)), true);
    addExp('Weekly Groceries', 2680, 'groceries', 'upi', clampDay(cur, Math.max(1, todayDay - 3)));
    addExp('Concert & Movie Night', 2950, 'entertainment', 'card', clampDay(cur, Math.max(1, todayDay - 2)));
    addExp('Gym & Wellness Pass', 2400, 'personal_care', 'upi', clampDay(cur, Math.max(1, todayDay - 2)));
    addExp('Thai Bistro Dinner', 3120, 'dining', 'card', clampDay(cur, Math.max(1, todayDay - 1)));
    addExp('Auto & Fuel Top-up', 1420, 'transport', 'cash', clampDay(cur, Math.max(1, todayDay - 1)));
    addExp('Morning Espresso', 320, 'dining', 'upi', clampDay(cur, todayDay));
    addExp('Organic Fruits', 640, 'groceries', 'upi', clampDay(cur, todayDay));

    // Previous months for MoM & 6-month trend
    addExp('Apartment Rent', 28000, 'housing', 'netbanking', `${prev}-01`, true);
    addExp('Groceries & Pantry', 9400, 'groceries', 'upi', `${prev}-06`);
    addExp('Dining & Delivery', 9800, 'dining', 'card', `${prev}-11`);
    addExp('Online Shopping', 11200, 'shopping', 'card', `${prev}-15`);
    addExp('Bills & Internet', 4950, 'utilities', 'upi', `${prev}-18`, true);
    addExp('Fuel & Transit', 4300, 'transport', 'wallet', `${prev}-21`);
    addExp('Index SIP', 16000, 'investments', 'netbanking', `${prev}-05`, true);
    addExp('Savings Transfer', 10000, 'savings', 'netbanking', `${prev}-05`, true);

    addExp('Apartment Rent', 28000, 'housing', 'netbanking', `${twoBack}-01`, true);
    addExp('Groceries', 8800, 'groceries', 'upi', `${twoBack}-09`);
    addExp('Weekend Trip', 9500, 'travel', 'card', `${twoBack}-14`);
    addExp('Dining Out', 7100, 'dining', 'card', `${twoBack}-20`);
    addExp('Index SIP', 15000, 'investments', 'netbanking', `${twoBack}-05`, true);
    addExp('Savings Transfer', 9000, 'savings', 'netbanking', `${twoBack}-05`, true);

    // Rich Future Plan samples across Day / Week / Month / Year horizons
    const addDaysKey = (days) => {
        const dt = new Date(now.getTime());
        dt.setDate(dt.getDate() + days);
        return getTodayKey(dt);
    };
    const nextM1 = shiftMonthKey(cur, 1);
    const nextM2 = shiftMonthKey(cur, 2);
    const nextM4 = shiftMonthKey(cur, 4);
    const futureSeeds = [
        ['Fresh Groceries Restock', 1800, 'groceries', 'day', addDaysKey(1), 'upi', 'essential', false, 'Weekly veggies & milk'],
        ['Dentist Routine Checkup', 1200, 'healthcare', 'day', addDaysKey(3), 'card', 'essential', false, 'Evening slot'],
        ['Weekend Dinner with Friends', 2400, 'dining', 'week', addDaysKey(5), 'card', 'optional', false, 'Birthday meetup'],
        ['Car Fuel & Wash', 2600, 'transport', 'week', addDaysKey(10), 'wallet', 'normal', false, 'Highway trip prep'],
        ['Home Maintenance & Filters', 3500, 'housing', 'month', `${nextM1}-08`, 'upi', 'normal', false, 'Water purifier service'],
        ['Annual Health Checkup Pack', 4999, 'healthcare', 'month', `${nextM2}-12`, 'card', 'essential', false, 'Preventive labs'],
        ['Goa Long Weekend Trip', 22000, 'travel', 'month', `${nextM4}-18`, 'card', 'optional', false, 'Flights + homestay'],
        ['Annual Term & Vehicle Insurance', 18500, 'insurance', 'year', clampDay(shiftMonthKey(cur, 6), 15), 'netbanking', 'essential', true, 'Yearly renewal'],
        ['Laptop Upgrade Fund', 45000, 'shopping', 'year', clampDay(shiftMonthKey(cur, 9), 20), 'card', 'optional', false, 'Planned annual purchase'],
    ];
    for (const [title, amount, category, horizon, plannedDate, paymentMode, priority, isRecurring, notes] of futureSeeds) {
        state.futureExpenses.push({
            id: uid(), title, amount, category, horizon, plannedDate, endDate: null,
            paymentMode, priority, status: 'planned', isRecurring, linkedExpenseId: null,
            notes, createdAt: iso, updatedAt: iso,
        });
    }

    return state;
}

const stateCache = new Map();

function loadState() {
    const session = getLocalSession();
    const isDemo = !session;
    const key = getStorageKey();
    try {
        const raw = localStorage.getItem(key);
        if (raw) {
            const cached = stateCache.get(key);
            if (cached && cached.raw === raw) {
                return cached.state;
            }
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed.futureExpenses)) parsed.futureExpenses = [];
            stateCache.set(key, { raw, state: parsed });
            return parsed;
        }
    } catch {
        // ignore
    }
    const fresh = createInitialState(isDemo);
    saveState(fresh);
    return fresh;
}

function saveState(state) {
    const key = getStorageKey();
    try {
        const raw = JSON.stringify(state);
        localStorage.setItem(key, raw);
        stateCache.set(key, { raw, state });
    } catch {
        // ignore
    }
}

const ok = (data, meta) => Promise.resolve(meta ? { data, meta } : { data });

function allCats(state) {
    return [
        ...DEFAULT_CATEGORIES.map((c, i) => ({ ...c, isSystem: true, sortOrder: i * 10 })),
        ...state.customCategories,
    ];
}

function catMap(state) {
    return new Map(allCats(state).map((c) => [c.id, c]));
}

function hydrateExpense(state, e) {
    const c = catMap(state).get(normalizeCategoryId(e.category)) || DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
    return {
        ...e,
        category: c.id,
        categoryLabel: c.label,
        categoryColor: c.color,
        categoryIcon: c.icon,
        categoryGroup: c.group,
    };
}

function ensurePlan(state, monthKey) {
    if (!state.plans[monthKey]) {
        state.plans[monthKey] = {
            monthKey,
            income: state.settings.defaultMonthlyIncome || 0,
            savingsTarget: round2(((state.settings.defaultMonthlyIncome || 0) * (state.settings.targetSavingsRate ?? 20)) / 100),
            notes: '',
            budgets: {},
            plannedItems: [],
        };
    }
    return state.plans[monthKey];
}

function buildPlanDto(state, monthKey) {
    const p = state.plans[monthKey] || {
        monthKey,
        income: state.settings.defaultMonthlyIncome || 0,
        savingsTarget: round2(((state.settings.defaultMonthlyIncome || 0) * (state.settings.targetSavingsRate ?? 20)) / 100),
        notes: '',
        budgets: {},
        plannedItems: [],
    };
    const cm = catMap(state);
    const monthExps = state.expenses.filter((e) => e.date.startsWith(monthKey));
    const actualByCat = new Map();
    for (const e of monthExps) {
        const cid = normalizeCategoryId(e.category);
        const cur = actualByCat.get(cid) || { total: 0, count: 0 };
        cur.total = round2(cur.total + e.amount);
        cur.count += 1;
        actualByCat.set(cid, cur);
    }

    const categoryBudgets = allCats(state).map((cat) => {
        const planned = Number(p.budgets[cat.id] || 0);
        const info = actualByCat.get(cat.id) || { total: 0, count: 0 };
        const remaining = round2(planned - info.total);
        const utilizationPct = planned > 0 ? round2((info.total / planned) * 100) : info.total > 0 ? 100 : 0;
        const status = planned > 0 ? (info.total > planned ? 'over' : info.total / planned >= 0.8 ? 'warning' : 'ok') : info.total > 0 ? 'warning' : 'unplanned';
        return {
            categoryId: cat.id, label: cat.label, group: cat.group, color: cat.color, icon: cat.icon,
            isFixed: Boolean(cat.isFixed), planned, actual: info.total, remaining, utilizationPct,
            txCount: info.count, plannedItemsTotal: 0, status,
        };
    });

    const sum = (rows, fn) => round2(rows.reduce((s, r) => s + fn(r), 0));
    const plannedAll = sum(categoryBudgets, (r) => r.planned);
    const plannedSavings = sum(categoryBudgets.filter((r) => r.group === 'savings'), (r) => r.planned);
    const plannedSpending = round2(plannedAll - plannedSavings);
    const actualAll = sum(categoryBudgets, (r) => r.actual);
    const actualSavings = sum(categoryBudgets.filter((r) => r.group === 'savings'), (r) => r.actual);
    const actualSpending = round2(actualAll - actualSavings);
    const plannedItems = p.plannedItems.map((i) => {
        const c = cm.get(normalizeCategoryId(i.category)) || DEFAULT_CATEGORIES[DEFAULT_CATEGORIES.length - 1];
        return { ...i, categoryLabel: c.label, categoryColor: c.color, categoryIcon: c.icon, categoryGroup: c.group };
    });
    const plannedItemsTotal = sum(plannedItems, (i) => i.amount);
    const plannedItemsCompleted = sum(plannedItems.filter((i) => i.completed), (i) => i.amount);

    return {
        monthKey,
        income: p.income,
        savingsTarget: p.savingsTarget,
        notes: p.notes || '',
        updatedAt: new Date().toISOString(),
        totals: {
            plannedAll, plannedSpending, plannedSavings, actualAll, actualSpending, actualSavings,
            unallocated: round2(p.income - plannedAll),
            remainingSpendingBudget: round2(plannedSpending - actualSpending),
            plannedItemsTotal,
            plannedItemsCompleted,
            plannedItemsPending: round2(plannedItemsTotal - plannedItemsCompleted),
        },
        categoryBudgets,
        groupBreakdown: GROUP_ORDER.map((gid) => {
            const g = CATEGORY_GROUPS[gid];
            const rows = categoryBudgets.filter((r) => r.group === gid);
            const planned = sum(rows, (r) => r.planned);
            const actual = sum(rows, (r) => r.actual);
            return {
                id: gid, label: g.label, shortLabel: g.shortLabel, color: g.color, targetRatio: g.targetRatio,
                planned, actual,
                actualRatioOfIncome: p.income > 0 ? round2((actual / p.income) * 100) : 0,
                plannedRatioOfIncome: p.income > 0 ? round2((planned / p.income) * 100) : 0,
            };
        }),
        plannedItems,
    };
}

function buildInsights(state, monthKeyInput) {
    const monthKey = monthKeyInput || getCurrentMonthKey();
    const prevKey = shiftMonthKey(monthKey, -1);
    const plan = buildPlanDto(state, monthKey);
    const prevPlan = buildPlanDto(state, prevKey);
    const cur = state.settings.currency;
    const now = new Date();
    const dInMonth = daysInMonth(monthKey);
    const curMk = getCurrentMonthKey(now);
    const daysElapsed = monthKey < curMk ? dInMonth : monthKey > curMk ? 0 : now.getDate();
    const daysRemaining = monthKey < curMk ? 0 : monthKey > curMk ? dInMonth : Math.max(1, dInMonth - now.getDate() + 1);
    const monthExps = state.expenses.filter((e) => e.date.startsWith(monthKey));
    const fixedSpend = round2(monthExps.filter((e) => e.isFixed && catMap(state).get(e.category)?.group !== 'savings').reduce((s, e) => s + e.amount, 0));
    const varSpend = round2(Math.max(0, plan.totals.actualSpending - fixedSpend));
    const projectedMonthEndSpending = daysElapsed > 0 && monthKey === curMk ? round2(fixedSpend + (varSpend / daysElapsed) * dInMonth) : plan.totals.actualSpending;

    const grpMap = new Map(plan.groupBreakdown.map((g) => [g.id, g]));
    const needsActual = round2((grpMap.get('essentials')?.actual || 0) + (grpMap.get('financial')?.actual || 0));
    const wantsActual = round2((grpMap.get('lifestyle')?.actual || 0) + (grpMap.get('other')?.actual || 0));
    const effectiveSavings = plan.income > 0 ? round2(Math.max(plan.totals.actualSavings, plan.income - plan.totals.actualSpending)) : plan.totals.actualSavings;
    const pctOf = (v) => (plan.income > 0 ? round2((v / plan.income) * 100) : 0);
    const momChangePct = prevPlan.totals.actualSpending > 0 ? round2(((plan.totals.actualSpending - prevPlan.totals.actualSpending) / prevPlan.totals.actualSpending) * 100) : null;
    const baseBudget = plan.totals.plannedSpending > 0 ? plan.totals.plannedSpending : Math.max(0, plan.income - plan.savingsTarget);
    const safeDailySpend = daysRemaining > 0 && baseBudget > 0 ? round2(Math.max(0, baseBudget - plan.totals.actualSpending) / daysRemaining) : 0;

    const tips = [];
    if (plan.income <= 0) {
        tips.push({ id: 'set-income', severity: 'medium', category: 'Planning', title: 'Add your monthly income to unlock personalized advice', message: 'Set income in Budgets to get your exact 50/30/20 split and safe daily pace.', monthlySavingsPotential: 0, yearlySavingsPotential: 0, actionLabel: 'Open Budgets', actionPath: '/planner' });
    }
    const over = plan.categoryBudgets.filter((b) => b.planned > 0 && b.actual > b.planned && b.group !== 'savings');
    for (const c of over.slice(0, 2)) {
        const diff = round2(c.actual - c.planned);
        tips.push({ id: `over-${c.categoryId}`, severity: 'high', category: c.label, title: `${c.label} is over budget by ${money(diff, cur)}`, message: `Spent ${money(c.actual, cur)} of ${money(c.planned, cur)} (${Math.round(c.utilizationPct)}%).`, monthlySavingsPotential: diff, yearlySavingsPotential: round2(diff * 12), actionLabel: 'Adjust', actionPath: '/planner' });
    }
    const near = plan.categoryBudgets.filter((b) => !b.isFixed && b.planned > 0 && b.actual < b.planned && b.actual / b.planned >= 0.8 && b.group !== 'savings');
    if (near[0] && daysRemaining > 2) {
        const c = near[0];
        tips.push({ id: `warn-${c.categoryId}`, severity: 'medium', category: c.label, title: `${c.label} is at ${Math.round(c.utilizationPct)}% with ${daysRemaining} days left`, message: `Only ${money(c.remaining, cur)} remains. Pace it to about ${money(c.remaining / daysRemaining, cur)}/day to stay on track.`, monthlySavingsPotential: 0, yearlySavingsPotential: 0, actionLabel: 'View', actionPath: `/expenses?month=${monthKey}&category=${c.categoryId}` });
    }
    const trimmable = plan.categoryBudgets.filter((b) => (b.group === 'lifestyle' || b.group === 'other') && b.actual > 0).sort((a, b) => b.actual - a.actual);
    if (trimmable[0] && trimmable[0].actual >= 500) {
        const top = trimmable[0];
        const s20 = round2(top.actual * 0.2);
        tips.push({ id: `trim-${top.categoryId}`, severity: 'opportunity', category: top.label, title: `Easy win: Trim ${top.label} by 20%`, message: `Cutting 20% of ${top.label} (${money(top.actual, cur)}) saves ${money(s20, cur)}/month.`, monthlySavingsPotential: s20, yearlySavingsPotential: round2(s20 * 12), actionLabel: 'Simulate', actionPath: '/insights' });
    }
    if (plan.income > 0 && pctOf(effectiveSavings) >= 20) {
        tips.push({ id: 'savings-win', severity: 'positive', category: 'Savings Goal', title: `Strong savings rate: ${Math.round(pctOf(effectiveSavings))}%`, message: 'You are beating the classic 20%+ savings benchmark this month.', monthlySavingsPotential: 0, yearlySavingsPotential: 0, actionLabel: 'View Plan', actionPath: '/planner' });
    }

    const trendKeys = [];
    for (let i = 5; i >= 0; i--) trendKeys.push(shiftMonthKey(monthKey, -i));
    const trend = trendKeys.map((mk) => {
        const p = buildPlanDto(state, mk);
        return { monthKey: mk, label: mk.slice(2), income: p.income, spending: p.totals.actualSpending, savings: p.totals.actualSavings, total: p.totals.actualAll, planned: p.totals.plannedSpending };
    });

    const healthScore = plan.income > 0 ? Math.min(100, Math.round(50 + Math.min(35, pctOf(effectiveSavings)) + (over.length === 0 ? 15 : 0))) : 0;
    const healthLabel = plan.income <= 0 ? 'Getting Started' : healthScore >= 85 ? 'Excellent' : healthScore >= 70 ? 'Good' : healthScore >= 50 ? 'Fair' : 'Needs Attention';

    return {
        monthKey, healthScore, healthLabel, income: plan.income, actualSpending: plan.totals.actualSpending,
        actualSavings: plan.totals.actualSavings, projectedMonthEndSpending, projectedSurplus: round2(plan.income - projectedMonthEndSpending),
        savingsRatePct: pctOf(effectiveSavings), safeDailySpend, daysRemaining, daysElapsed, daysInMonth: dInMonth,
        momChangePct, previousMonthSpending: prevPlan.totals.actualSpending,
        recurringMonthlyTotal: round2(state.recurringItems.reduce((s, r) => s + r.amount, 0)),
        recurringShareOfIncomePct: pctOf(state.recurringItems.reduce((s, r) => s + r.amount, 0)),
        rule503020: {
            needs: { actual: needsActual, planned: 0, pct: pctOf(needsActual), targetPct: 50 },
            wants: { actual: wantsActual, planned: 0, pct: pctOf(wantsActual), targetPct: 30 },
            savings: { actual: effectiveSavings, planned: plan.savingsTarget, pct: pctOf(effectiveSavings), targetPct: 20 },
        },
        scoreBreakdown: [],
        tips,
        trend,
        trimmableCategories: trimmable.map((c) => ({ categoryId: c.categoryId, label: c.label, color: c.color, icon: c.icon, actual: c.actual, group: c.group })),
    };
}

function buildCsv(state, params = {}) {
    const filtered = filterExpenses(state, params).items;
    const esc = (v) => {
        let s = String(v ?? '');
        if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [
        'Date,Title,Category,Group,Amount,Payment Mode,Type,Notes',
        ...filtered.map((r) => [r.date, r.title, r.categoryLabel, r.categoryGroup, r.amount, r.paymentMode, r.isFixed ? 'Fixed' : 'Variable', r.notes].map(esc).join(',')),
    ].join('\n');
}

function filterExpenses(state, params = {}) {
    let rows = state.expenses.map((e) => hydrateExpense(state, e));
    if (params.month) rows = rows.filter((r) => r.date.startsWith(params.month));
    if (params.from) rows = rows.filter((r) => r.date >= params.from);
    if (params.to) rows = rows.filter((r) => r.date <= params.to);
    if (params.category) rows = rows.filter((r) => r.category === normalizeCategoryId(params.category));
    if (params.group) rows = rows.filter((r) => r.categoryGroup === params.group);
    if (params.paymentMode) rows = rows.filter((r) => r.paymentMode === params.paymentMode);
    if (params.search) {
        const q = params.search.toLowerCase();
        rows = rows.filter((r) => r.title.toLowerCase().includes(q) || (r.notes || '').toLowerCase().includes(q) || r.categoryLabel.toLowerCase().includes(q));
    }
    const sortBy = params.sortBy || 'date';
    const dir = params.sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
        if (sortBy === 'amount') return (a.amount - b.amount) * dir;
        if (sortBy === 'title') return a.title.localeCompare(b.title) * dir;
        return a.date.localeCompare(b.date) * dir || b.createdAt.localeCompare(a.createdAt);
    });
    const total = rows.length;
    const totalAmount = round2(rows.reduce((s, r) => s + r.amount, 0));
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Number(params.limit) || 25);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const items = rows.slice((page - 1) * limit, page * limit);
    return { items, meta: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1, totalAmount } };
}

export const localApi = {
    auth: {
        me: async () => {
            const session = getLocalSession();
            if (!session) return { data: { authenticated: false, user: null, sessionsCount: 0 } };
            const user = getLocalAuthUsers().find((u) => u.id === session.userId);
            if (!user) {
                saveLocalSession(null);
                return { data: { authenticated: false, user: null, sessionsCount: 0 } };
            }
            return { data: { authenticated: true, user: toLocalUserDto(user), sessionsCount: 1 } };
        },
        signup: async ({ name, email, password }) => {
            const cleanEmail = String(email || '').trim().toLowerCase();
            if (!name || String(name).trim().length < 2) throw new Error('Name must be at least 2 characters');
            if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Please enter a valid email address');
            if (!password || String(password).length < 8) throw new Error('Password must be at least 8 characters');
            const users = getLocalAuthUsers();
            if (users.some((u) => u.email === cleanEmail)) {
                throw new Error('An account with this email already exists.');
            }
            const id = uid();
            const salt = uid();
            const passwordHash = await hashLocalPassword(password, salt);
            const now = new Date().toISOString();
            const user = { id, email: cleanEmail, name: String(name).trim(), salt, passwordHash, role: 'user', createdAt: now, lastLoginAt: now };
            users.push(user);
            saveLocalAuthUsers(users);
            // Initialize clean empty workspace for the new user
            localStorage.setItem(`spendwise_user_state_${id}`, JSON.stringify(createInitialState(false)));
            const session = { id: uid(), userId: id, token: uid(), createdAt: now, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() };
            saveLocalSession(session);
            return { data: { user: toLocalUserDto(user), token: session.token, expiresAt: session.expiresAt } };
        },
        signin: async ({ email, password }) => {
            const cleanEmail = String(email || '').trim().toLowerCase();
            const users = getLocalAuthUsers();
            const user = users.find((u) => u.email === cleanEmail);
            if (!user) throw new Error('Invalid email or password.');
            const hash = await hashLocalPassword(password, user.salt);
            if (hash !== user.passwordHash) throw new Error('Invalid email or password.');
            const now = new Date().toISOString();
            user.lastLoginAt = now;
            saveLocalAuthUsers(users);
            const session = { id: uid(), userId: user.id, token: uid(), createdAt: now, expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() };
            saveLocalSession(session);
            return { data: { user: toLocalUserDto(user), token: session.token, expiresAt: session.expiresAt } };
        },
        signout: async () => {
            saveLocalSession(null);
            return { data: { signedOut: true } };
        },
        updateProfile: async ({ name }) => {
            const session = getLocalSession();
            if (!session) throw new Error('Please sign in to update your profile.');
            const users = getLocalAuthUsers();
            const user = users.find((u) => u.id === session.userId);
            if (!user) throw new Error('Account not found.');
            user.name = String(name).trim();
            saveLocalAuthUsers(users);
            return { data: toLocalUserDto(user) };
        },
        changePassword: async ({ currentPassword, newPassword }) => {
            const session = getLocalSession();
            if (!session) throw new Error('Please sign in.');
            const users = getLocalAuthUsers();
            const user = users.find((u) => u.id === session.userId);
            if (!user) throw new Error('Account not found.');
            const curHash = await hashLocalPassword(currentPassword, user.salt);
            if (curHash !== user.passwordHash) throw new Error('Current password is incorrect.');
            if (!newPassword || newPassword.length < 8) throw new Error('New password must be at least 8 characters');
            user.salt = uid();
            user.passwordHash = await hashLocalPassword(newPassword, user.salt);
            saveLocalAuthUsers(users);
            return { data: { changed: true, revokedOtherSessions: 0 } };
        },
        sessions: async () => {
            const session = getLocalSession();
            if (!session) return { data: [] };
            return {
                data: [{
                    id: session.id,
                    userAgent: 'This browser (local account)',
                    createdAt: session.createdAt,
                    expiresAt: session.expiresAt,
                    isCurrent: true,
                }],
            };
        },
        revokeSession: async () => ({ data: { revokedId: '' } }),
        signoutOthers: async () => ({ data: { revokedCount: 0 } }),
        deleteAccount: async ({ password }) => {
            const session = getLocalSession();
            if (!session) throw new Error('Please sign in.');
            const users = getLocalAuthUsers();
            const user = users.find((u) => u.id === session.userId);
            if (!user) throw new Error('Account not found.');
            const hash = await hashLocalPassword(password, user.salt);
            if (hash !== user.passwordHash) throw new Error('Incorrect password.');
            saveLocalAuthUsers(users.filter((u) => u.id !== user.id));
            localStorage.removeItem(`spendwise_user_state_${user.id}`);
            localStorage.removeItem(LIVE_STORAGE_KEY);
            saveLocalSession(null);
            return { data: { deleted: true } };
        },
    },
    health: () => ok({ status: 'ok', mode: getLocalSession() ? 'user' : 'guest-demo' }),
    categories: {
        list: () => {
            const state = loadState();
            const categories = allCats(state);
            const groups = GROUP_ORDER.map((gid) => ({ ...CATEGORY_GROUPS[gid], categories: categories.filter((c) => c.group === gid) }));
            return ok({ categories, groups });
        },
        create: (data) => {
            const state = loadState();
            const id = `custom_${data.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')}`;
            const cat = { id, label: data.label, group: data.group, color: data.color, icon: data.icon || 'MoreHorizontal', defaultShare: 0, isFixed: false, isSystem: false, sortOrder: 500, createdAt: new Date().toISOString() };
            state.customCategories.push(cat);
            saveState(state);
            return ok(cat);
        },
        update: (id, data) => {
            const state = loadState();
            const idx = state.customCategories.findIndex((c) => c.id === id);
            if (idx >= 0) {
                state.customCategories[idx] = { ...state.customCategories[idx], ...data };
                saveState(state);
                return ok(state.customCategories[idx]);
            }
            return ok({ id, ...data });
        },
        remove: (id) => {
            const state = loadState();
            state.customCategories = state.customCategories.filter((c) => c.id !== id);
            state.expenses.forEach((e) => { if (e.category === id) e.category = 'others'; });
            saveState(state);
            return ok({ deletedId: id, reassignedTo: 'others' });
        },
    },
    expenses: {
        list: (params) => {
            const { items, meta } = filterExpenses(loadState(), params);
            return ok(items, meta);
        },
        get: (id) => {
            const state = loadState();
            const found = state.expenses.find((e) => e.id === id);
            if (!found) return Promise.reject(new Error('Expense not found'));
            return ok(hydrateExpense(state, found));
        },
        create: (data) => {
            const state = loadState();
            const iso = new Date().toISOString();
            const rec = { ...data, id: uid(), category: normalizeCategoryId(data.category), createdAt: iso, updatedAt: iso };
            state.expenses.unshift(rec);
            saveState(state);
            return ok(hydrateExpense(state, rec));
        },
        update: (id, data) => {
            const state = loadState();
            const idx = state.expenses.findIndex((e) => e.id === id);
            if (idx < 0) return Promise.reject(new Error('Expense not found'));
            state.expenses[idx] = { ...state.expenses[idx], ...data, updatedAt: new Date().toISOString() };
            saveState(state);
            return ok(hydrateExpense(state, state.expenses[idx]));
        },
        remove: (id) => {
            const state = loadState();
            state.expenses = state.expenses.filter((e) => e.id !== id);
            for (const p of Object.values(state.plans)) {
                for (const item of p.plannedItems) {
                    if (item.linkedExpenseId === id) {
                        item.completed = false;
                        item.linkedExpenseId = null;
                    }
                }
            }
            for (const f of state.futureExpenses) {
                if (f.linkedExpenseId === id) {
                    f.status = 'planned';
                    f.linkedExpenseId = null;
                }
            }
            saveState(state);
            return ok({ deletedId: id });
        },
        importBulk: ({ items = [], skipDuplicates = true } = {}) => {
            const state = loadState();
            const iso = new Date().toISOString();
            const existingKeys = new Set(
                state.expenses.map((e) => `${e.date}|${e.title.trim().toLowerCase()}|${round2(e.amount).toFixed(2)}`),
            );
            const batchKeys = new Set();
            let imported = 0;
            let skippedDuplicates = 0;
            for (const item of items) {
                const key = `${item.date}|${String(item.title).trim().toLowerCase()}|${round2(item.amount).toFixed(2)}`;
                if (skipDuplicates && (existingKeys.has(key) || batchKeys.has(key))) {
                    skippedDuplicates++;
                    continue;
                }
                batchKeys.add(key);
                state.expenses.unshift({
                    id: uid(),
                    title: item.title,
                    amount: round2(Number(item.amount)),
                    category: normalizeCategoryId(item.category),
                    paymentMode: item.paymentMode || 'upi',
                    date: item.date,
                    notes: item.notes || '',
                    isFixed: Boolean(item.isFixed),
                    plannedItemId: null,
                    createdAt: iso,
                    updatedAt: iso,
                });
                imported++;
            }
            saveState(state);
            return ok({ imported, skippedDuplicates, totalReceived: items.length });
        },
        exportRows: (params = {}) => {
            const { items } = filterExpenses(loadState(), { ...params, page: 1, limit: 100000 });
            return ok(items);
        },
        exportCsvUrl: (params) => {
            const csv = buildCsv(loadState(), params);
            return URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
        },
    },
    plans: {
        get: (mk) => ok(buildPlanDto(loadState(), mk)),
        save: (mk, data) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            if (data.income !== undefined) p.income = data.income;
            if (data.savingsTarget !== undefined) p.savingsTarget = data.savingsTarget;
            if (data.budgets) {
                for (const [k, v] of Object.entries(data.budgets)) {
                    if (v > 0) p.budgets[k] = v;
                    else delete p.budgets[k];
                }
            }
            saveState(state);
            return ok(buildPlanDto(state, mk));
        },
        autoPlan: (mk, data) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            p.income = data.income;
            p.savingsTarget = round2(data.income * data.savingsRatio);
            p.budgets = {};
            const assign = (group, total) => {
                const cats = DEFAULT_CATEGORIES.filter((c) => c.group === group && c.defaultShare > 0);
                const s = cats.reduce((a, c) => a + c.defaultShare, 0);
                for (const c of cats) p.budgets[c.id] = Math.round(((c.defaultShare / s) * total) / 100) * 100;
            };
            assign('essentials', data.income * data.needsRatio);
            assign('lifestyle', data.income * data.wantsRatio);
            assign('savings', data.income * data.savingsRatio);
            saveState(state);
            return ok(buildPlanDto(state, mk));
        },
        copyPrevious: (mk) => {
            const state = loadState();
            const prev = state.plans[shiftMonthKey(mk, -1)];
            if (!prev) return Promise.reject(new Error('No plan found in previous month'));
            const p = ensurePlan(state, mk);
            p.income = prev.income;
            p.savingsTarget = prev.savingsTarget;
            p.budgets = { ...prev.budgets };
            saveState(state);
            return ok(buildPlanDto(state, mk));
        },
        applyRecurring: (mk) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            let addedCount = 0;
            for (const tpl of state.recurringItems.filter((r) => r.isActive)) {
                if (p.plannedItems.some((i) => i.recurringTemplateId === tpl.id)) continue;
                p.plannedItems.push({ id: uid(), monthKey: mk, title: tpl.title, amount: tpl.amount, category: tpl.category, dueDate: clampDay(mk, tpl.dayOfMonth), isRecurring: true, recurringTemplateId: tpl.id, completed: false, linkedExpenseId: null, notes: tpl.notes || '' });
                addedCount++;
            }
            saveState(state);
            return ok({ addedCount, plan: buildPlanDto(state, mk) });
        },
        addItem: (mk, data) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            const item = { id: uid(), monthKey: mk, ...data, completed: false, linkedExpenseId: null };
            p.plannedItems.push(item);
            saveState(state);
            return ok(item);
        },
        updateItem: (mk, itemId, data) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            const idx = p.plannedItems.findIndex((i) => i.id === itemId);
            if (idx < 0) return Promise.reject(new Error('Planned item not found'));
            p.plannedItems[idx] = { ...p.plannedItems[idx], ...data };
            saveState(state);
            return ok(p.plannedItems[idx]);
        },
        markPaid: (mk, itemId, data = {}) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            const item = p.plannedItems.find((i) => i.id === itemId);
            if (!item) return Promise.reject(new Error('Planned item not found'));
            let expense = null;
            if (data.logExpense !== false && !item.linkedExpenseId) {
                const iso = new Date().toISOString();
                expense = { id: uid(), title: item.title, amount: item.amount, category: item.category, paymentMode: data.paymentMode || 'upi', date: item.dueDate || getTodayKey(), notes: '', isFixed: item.isRecurring, plannedItemId: item.id, createdAt: iso, updatedAt: iso };
                state.expenses.unshift(expense);
                item.linkedExpenseId = expense.id;
            }
            item.completed = true;
            saveState(state);
            return ok({ item, expense: expense ? hydrateExpense(state, expense) : null });
        },
        removeItem: (mk, itemId) => {
            const state = loadState();
            const p = ensurePlan(state, mk);
            p.plannedItems = p.plannedItems.filter((i) => i.id !== itemId);
            saveState(state);
            return ok({ deletedId: itemId });
        },
    },
    recurring: {
        list: () => ok(loadState().recurringItems),
        create: (data) => {
            const state = loadState();
            const item = { id: uid(), ...data, isActive: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
            state.recurringItems.push(item);
            saveState(state);
            return ok(item);
        },
        update: (id, data) => {
            const state = loadState();
            const idx = state.recurringItems.findIndex((r) => r.id === id);
            if (idx < 0) return Promise.reject(new Error('Recurring item not found'));
            state.recurringItems[idx] = { ...state.recurringItems[idx], ...data };
            saveState(state);
            return ok(state.recurringItems[idx]);
        },
        remove: (id) => {
            const state = loadState();
            state.recurringItems = state.recurringItems.filter((r) => r.id !== id);
            saveState(state);
            return ok({ deletedId: id });
        },
    },
    insights: {
        dashboard: (mk) => {
            const state = loadState();
            const report = buildInsights(state, mk);
            const plan = buildPlanDto(state, report.monthKey);
            const todayKey = getTodayKey();
            const todayTotal = round2(state.expenses.filter((e) => e.date === todayKey).reduce((s, e) => s + e.amount, 0));
            const allTimeTotal = round2(state.expenses.reduce((s, e) => s + e.amount, 0));
            const pending = plan.plannedItems.filter((i) => !i.completed);
            return ok({
                monthKey: report.monthKey, todayKey, todayTotal,
                monthSpending: plan.totals.actualSpending, monthSavings: plan.totals.actualSavings, monthAll: plan.totals.actualAll,
                income: plan.income, plannedSpending: plan.totals.plannedSpending, plannedSavings: plan.totals.plannedSavings,
                remainingSpendingBudget: round2((plan.totals.plannedSpending > 0 ? plan.totals.plannedSpending : Math.max(0, plan.income - plan.savingsTarget)) - plan.totals.actualSpending),
                unallocated: plan.totals.unallocated, savingsRatePct: report.savingsRatePct,
                safeDailySpend: report.safeDailySpend, daysRemaining: report.daysRemaining, daysElapsed: report.daysElapsed, daysInMonth: report.daysInMonth,
                previousMonthSpending: report.previousMonthSpending, momChangePct: report.momChangePct,
                allTimeTotal, projectedMonthEndSpending: report.projectedMonthEndSpending,
                pendingPlannedCount: pending.length, pendingPlannedTotal: round2(pending.reduce((s, i) => s + i.amount, 0)),
                topInsight: report.tips[0] || null,
                categoryBreakdownMonth: plan.categoryBudgets.filter((b) => b.actual > 0).map((b) => ({ categoryId: b.categoryId, name: b.label, value: b.actual, color: b.color, group: b.group, planned: b.planned })).sort((a, b) => b.value - a.value),
                categoryBreakdownAll: [],
            });
        },
        report: (mk) => ok(buildInsights(loadState(), mk)),
        wallets: (mk) => {
            const state = loadState();
            const monthKey = mk || getCurrentMonthKey();
            const monthExps = state.expenses.filter((e) => e.date.startsWith(monthKey));
            const grand = monthExps.reduce((s, e) => s + e.amount, 0);
            return ok(WALLET_META.map((w) => {
                const sub = monthExps.filter((e) => e.paymentMode === w.id);
                const spent = round2(sub.reduce((s, e) => s + e.amount, 0));
                return { ...w, spent, txCount: sub.length, sharePct: grand > 0 ? round2((spent / grand) * 100) : 0 };
            }));
        },
        notifications: (mk) => {
            const state = loadState();
            const plan = buildPlanDto(state, mk || getCurrentMonthKey());
            const cur = state.settings.currency;
            const alerts = [];
            for (const r of plan.categoryBudgets) {
                if (r.planned <= 0 || r.group === 'savings') continue;
                const ratio = r.actual / r.planned;
                if (ratio > 1) alerts.push({ id: `over-${r.categoryId}`, level: 'danger', title: `${r.label} exceeded budget`, message: `Spent ${money(r.actual, cur)} of ${money(r.planned, cur)}.`, timestamp: new Date().toISOString(), actionPath: `/expenses?month=${plan.monthKey}&category=${r.categoryId}`, actionLabel: 'Review' });
                else if (!r.isFixed && ratio >= 0.75) alerts.push({ id: `warn-${r.categoryId}`, level: ratio >= 0.9 ? 'warning' : 'info', title: `${r.label} at ${Math.round(ratio * 100)}%`, message: `${money(r.remaining, cur)} left this month.`, timestamp: new Date().toISOString(), actionPath: '/planner', actionLabel: 'View Budget' });
            }
            if (plan.totals.plannedSavings > 0 && plan.totals.actualSavings >= plan.totals.plannedSavings) {
                alerts.push({ id: `win-${plan.monthKey}`, level: 'success', title: 'Savings goal hit!', message: `You saved ${money(plan.totals.actualSavings, cur)} against ${money(plan.totals.plannedSavings, cur)}.`, timestamp: new Date().toISOString(), actionPath: '/insights', actionLabel: 'Insights' });
            }
            return ok(alerts);
        },
    },
    settings: {
        get: () => ok(loadState().settings),
        update: (data) => {
            const state = loadState();
            state.settings = { ...state.settings, ...data };
            saveState(state);
            return ok(state.settings);
        },
    },
    future: {
        forecast: () => {
            const state = loadState();
            const now = new Date();
            const allItems = state.futureExpenses
                .map((f) => hydrateExpense(state, f))
                .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
            const activeItems = allItems.filter((i) => i.status !== 'skipped');
            const recurring = state.recurringItems.filter((r) => r.isActive);
            const monthlyIncome = state.settings.defaultMonthlyIncome || 0;
            const monthlyRecurringTotal = round2(recurring.reduce((s, r) => s + r.amount, 0));
            const plannedItems = allItems.filter((i) => i.status === 'planned');
            const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
            const addDays = (base, d) => { const x = new Date(base.getTime()); x.setDate(x.getDate() + d); return x; };
            const startOfWeek = (d) => { const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate()); dt.setDate(dt.getDate() - ((dt.getDay() + 6) % 7)); return dt; };

            const days = Array.from({ length: 14 }, (_, i) => {
                const dt = addDays(now, i);
                const dateKey = getTodayKey(dt);
                const items = activeItems.filter((f) => f.plannedDate === dateKey);
                const recDue = recurring.filter((r) => clampDay(dateKey.slice(0, 7), r.dayOfMonth) === dateKey);
                const plannedAmount = round2(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
                const recurringAmount = round2(recDue.reduce((s, r) => s + r.amount, 0));
                return {
                    date: dateKey,
                    label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${DAY_SHORT[dt.getDay()]} ${dt.getDate()}`,
                    shortDay: DAY_SHORT[dt.getDay()],
                    dayNum: dt.getDate(),
                    monthShort: MONTH_SHORT[dt.getMonth()],
                    plannedAmount,
                    recurringAmount,
                    totalOutflow: round2(plannedAmount + recurringAmount),
                    items,
                    recurringDue: recDue,
                };
            });

            const ws0 = startOfWeek(now);
            const weeks = Array.from({ length: 8 }, (_, w) => {
                const ws = addDays(ws0, w * 7);
                const we = addDays(ws, 6);
                const startKey = getTodayKey(ws);
                const endKey = getTodayKey(we);
                const items = activeItems.filter((f) => f.plannedDate >= startKey && f.plannedDate <= endKey);
                const plannedAmount = round2(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
                const essentialAmount = round2(items.filter((x) => x.status === 'planned' && x.priority === 'essential').reduce((s, x) => s + x.amount, 0));
                let recurringAmount = 0;
                for (let d = 0; d < 7; d++) {
                    const dk = getTodayKey(addDays(ws, d));
                    for (const r of recurring) {
                        if (clampDay(dk.slice(0, 7), r.dayOfMonth) === dk) recurringAmount += r.amount;
                    }
                }
                recurringAmount = round2(recurringAmount);
                return {
                    weekIndex: w + 1,
                    label: w === 0 ? 'This Week' : w === 1 ? 'Next Week' : `Week ${w + 1}`,
                    rangeLabel: `${ws.getDate()} ${MONTH_SHORT[ws.getMonth()]} – ${we.getDate()} ${MONTH_SHORT[we.getMonth()]}`,
                    startDate: startKey,
                    endDate: endKey,
                    plannedAmount,
                    essentialAmount,
                    recurringAmount,
                    totalOutflow: round2(plannedAmount + recurringAmount),
                    items,
                };
            });

            const curMonth = getCurrentMonthKey(now);
            const months = Array.from({ length: 12 }, (_, m) => {
                const mk = shiftMonthKey(curMonth, m);
                const items = activeItems.filter((f) => f.plannedDate.startsWith(mk));
                const plannedAmount = round2(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
                const income = (state.plans[mk]?.income > 0 ? state.plans[mk].income : monthlyIncome) || 0;
                const totalOutflow = round2(plannedAmount + monthlyRecurringTotal);
                const [yr, mo] = mk.split('-').map(Number);
                return {
                    monthKey: mk,
                    label: `${MONTH_SHORT[mo - 1]} ${yr}`,
                    shortLabel: MONTH_SHORT[mo - 1],
                    year: yr,
                    income,
                    plannedAmount,
                    recurringAmount: monthlyRecurringTotal,
                    totalOutflow,
                    projectedSurplus: round2(income - totalOutflow),
                    items,
                };
            });

            const yearSet = new Set([String(now.getFullYear()), String(now.getFullYear() + 1)]);
            activeItems.forEach((f) => yearSet.add(f.plannedDate.slice(0, 4)));
            const years = [...yearSet].sort().map((yr) => {
                const items = activeItems.filter((f) => f.plannedDate.startsWith(yr));
                const plannedAmount = round2(items.filter((x) => x.status === 'planned').reduce((s, x) => s + x.amount, 0));
                const recurringAnnual = round2(monthlyRecurringTotal * 12);
                const incomeAnnual = round2(monthlyIncome * 12);
                const quarters = [1, 2, 3, 4].map((q) => {
                    const mStart = String((q - 1) * 3 + 1).padStart(2, '0');
                    const mEnd = String(q * 3).padStart(2, '0');
                    const qItems = items.filter((f) => f.plannedDate.slice(5, 7) >= mStart && f.plannedDate.slice(5, 7) <= mEnd && f.status === 'planned');
                    return { quarter: `Q${q}`, amount: round2(qItems.reduce((s, x) => s + x.amount, 0)), count: qItems.length };
                });
                return {
                    year: yr, incomeAnnual, plannedAmount, recurringAnnual,
                    totalOutflow: round2(plannedAmount + recurringAnnual),
                    projectedSurplus: round2(incomeAnnual - plannedAmount - recurringAnnual),
                    quarters, items,
                };
            });

            return ok({
                summary: {
                    monthlyIncome, monthlyRecurringTotal,
                    totalPlanned: round2(plannedItems.reduce((s, i) => s + i.amount, 0)),
                    totalEssential: round2(plannedItems.filter((i) => i.priority === 'essential').reduce((s, i) => s + i.amount, 0)),
                    totalOptional: round2(plannedItems.filter((i) => i.priority === 'optional').reduce((s, i) => s + i.amount, 0)),
                    completedTotal: round2(allItems.filter((i) => i.status === 'completed').reduce((s, i) => s + i.amount, 0)),
                    itemCount: plannedItems.length,
                    next12MonthsOutflow: round2(months.reduce((s, m) => s + m.totalOutflow, 0)),
                    next12MonthsIncome: round2(months.reduce((s, m) => s + m.income, 0)),
                    next12MonthsSurplus: round2(months.reduce((s, m) => s + m.projectedSurplus, 0)),
                },
                days, weeks, months, years, items: allItems,
            });
        },
        list: (params = {}) => {
            const state = loadState();
            let rows = state.futureExpenses.map((f) => hydrateExpense(state, f));
            if (params.horizon) rows = rows.filter((r) => r.horizon === params.horizon);
            if (params.status) rows = rows.filter((r) => r.status === params.status);
            if (params.from) rows = rows.filter((r) => r.plannedDate >= params.from);
            if (params.to) rows = rows.filter((r) => r.plannedDate <= params.to);
            rows.sort((a, b) => a.plannedDate.localeCompare(b.plannedDate));
            return ok(rows);
        },
        create: (data) => {
            const state = loadState();
            const iso = new Date().toISOString();
            const rec = {
                id: uid(), title: data.title, amount: round2(Number(data.amount)),
                category: normalizeCategoryId(data.category), horizon: data.horizon || 'month',
                plannedDate: data.plannedDate, endDate: data.endDate || null,
                paymentMode: data.paymentMode || 'upi', priority: data.priority || 'normal',
                status: 'planned', isRecurring: Boolean(data.isRecurring), linkedExpenseId: null,
                notes: data.notes || '', createdAt: iso, updatedAt: iso,
            };
            state.futureExpenses.push(rec);
            saveState(state);
            return ok(hydrateExpense(state, rec));
        },
        update: (id, data) => {
            const state = loadState();
            const idx = state.futureExpenses.findIndex((f) => f.id === id);
            if (idx < 0) return Promise.reject(new Error('Future plan item not found'));
            state.futureExpenses[idx] = { ...state.futureExpenses[idx], ...data, updatedAt: new Date().toISOString() };
            saveState(state);
            return ok(hydrateExpense(state, state.futureExpenses[idx]));
        },
        convert: (id, opts = {}) => {
            const state = loadState();
            const item = state.futureExpenses.find((f) => f.id === id);
            if (!item) return Promise.reject(new Error('Future plan item not found'));
            if (item.status === 'completed' && item.linkedExpenseId) {
                return Promise.reject(new Error('Future plan item is already converted to an expense'));
            }
            const iso = new Date().toISOString();
            const exp = {
                id: uid(), title: item.title, amount: item.amount, category: item.category,
                paymentMode: opts.paymentMode || item.paymentMode, date: opts.date || item.plannedDate,
                notes: item.notes ? `${item.notes} (from Future Plan)` : 'Logged from Future Plan',
                isFixed: item.isRecurring, plannedItemId: null, createdAt: iso, updatedAt: iso,
            };
            state.expenses.unshift(exp);
            item.status = 'completed';
            item.linkedExpenseId = exp.id;
            item.updatedAt = iso;
            saveState(state);
            return ok({ futureItem: hydrateExpense(state, item), expense: hydrateExpense(state, exp) });
        },
        copyToBudget: ({ monthKey }) => {
            const state = loadState();
            const p = ensurePlan(state, monthKey);
            const existing = new Set(p.plannedItems.map((e) => `${e.title.trim().toLowerCase()}|${e.dueDate || ''}|${round2(e.amount).toFixed(2)}`));
            let addedCount = 0;
            let skippedCount = 0;
            for (const f of state.futureExpenses) {
                if (f.status !== 'planned' || !f.plannedDate.startsWith(monthKey)) continue;
                const key = `${f.title.trim().toLowerCase()}|${f.plannedDate}|${round2(f.amount).toFixed(2)}`;
                if (existing.has(key)) { skippedCount++; continue; }
                p.plannedItems.push({
                    id: uid(), monthKey, title: f.title, amount: f.amount, category: f.category,
                    dueDate: f.plannedDate, isRecurring: f.isRecurring, recurringTemplateId: null,
                    completed: false, linkedExpenseId: null, notes: f.notes || '',
                    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
                });
                addedCount++;
            }
            saveState(state);
            return ok({ monthKey, addedCount, skippedCount });
        },
        remove: (id) => {
            const state = loadState();
            state.futureExpenses = state.futureExpenses.filter((f) => f.id !== id);
            saveState(state);
            return ok({ deletedId: id });
        },
    },
    backup: {
        stats: () => {
            const state = loadState();
            return ok({ expenses: state.expenses.length, totalCategories: allCats(state).length, customCategories: state.customCategories.length, monthlyPlans: Object.keys(state.plans).length, plannedItems: Object.values(state.plans).reduce((s, p) => s + p.plannedItems.length, 0), recurringItems: state.recurringItems.length, futureExpenses: state.futureExpenses.length });
        },
        exportAll: () => {
            const state = loadState();
            return ok({ version: 2, exportedAt: new Date().toISOString(), customCategories: state.customCategories, expenses: state.expenses, monthlyPlans: Object.values(state.plans), recurringItems: state.recurringItems, futureExpenses: state.futureExpenses, settings: state.settings });
        },
        importAll: (payload) => {
            const state = createInitialState(false);
            if (Array.isArray(payload)) {
                state.expenses = payload.map((e) => ({ ...e, id: e.id || uid(), category: normalizeCategoryId(e.category) }));
            } else {
                state.customCategories = payload.customCategories || [];
                state.expenses = payload.expenses || [];
                state.recurringItems = payload.recurringItems || [];
                state.futureExpenses = payload.futureExpenses || [];
                state.settings = { ...state.settings, ...(payload.settings || {}) };
                for (const p of payload.monthlyPlans || []) state.plans[p.monthKey] = p;
            }
            saveState(state);
            return ok({ importedExpenses: state.expenses.length, importedPlans: Object.keys(state.plans).length, importedRecurring: state.recurringItems.length });
        },
        resetAll: () => {
            saveState(createInitialState(false));
            return ok({ reset: true });
        },
        seedDemo: () => {
            saveState(createInitialState(true));
            return ok({ seeded: true });
        },
    },
    ...createLocalCollabApi(() => {
        const s = getLocalSession();
        if (!s) return null;
        const users = getLocalAuthUsers();
        const u = users.find((x) => x.id === s.userId);
        return u ? toLocalUserDto(u) : null;
    }),
};
