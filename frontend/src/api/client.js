import { getLocalDataMode, localApi, setLocalDataMode } from './localAdapter';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';
const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export const getDataMode = () => getLocalDataMode();
export const setDataMode = (mode) => setLocalDataMode(mode);

export class ApiError extends Error {
    constructor(message, status, code, details) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

async function request(path, options = {}) {
    const mode = getLocalDataMode();
    const res = await fetch(`${API_BASE}${path}`, {
        credentials: 'include',
        headers: {
            'X-SpendWise-Mode': mode,
            ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...options.headers,
        },
        ...options,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
        if (!res.ok) {
            throw new ApiError(`Request failed (${res.status})`, res.status, 'HTTP_ERROR');
        }
        return res.text();
    }

    const payload = await res.json();
    if (!res.ok) {
        const err = payload?.error || {};
        throw new ApiError(
            err.message || `Request failed (${res.status})`,
            res.status,
            err.code || 'API_ERROR',
            err.details,
        );
    }
    return payload;
}

function toQueryString(params = {}) {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
            sp.set(k, String(v));
        }
    }
    const str = sp.toString();
    return str ? `?${str}` : '';
}

const restApi = {
    auth: {
        me: () => request('/auth/me'),
        signup: (data) => request('/auth/signup', { method: 'POST', body: JSON.stringify(data) }),
        signin: (data) => request('/auth/signin', { method: 'POST', body: JSON.stringify(data) }),
        signout: () => request('/auth/signout', { method: 'POST' }),
        updateProfile: (data) => request('/auth/profile', { method: 'PATCH', body: JSON.stringify(data) }),
        changePassword: (data) => request('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
        sessions: () => request('/auth/sessions'),
        revokeSession: (id) => request(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        signoutOthers: () => request('/auth/signout-others', { method: 'POST' }),
        deleteAccount: (data) => request('/auth/account', { method: 'DELETE', body: JSON.stringify(data) }),
    },

    health: () => request('/health'),

    categories: {
        list: () => request('/categories'),
        create: (data) => request('/categories', { method: 'POST', body: JSON.stringify(data) }),
        update: (id, data) => request(`/categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
        remove: (id) => request(`/categories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },

    expenses: {
        list: (params) => request(`/expenses${toQueryString(params)}`),
        get: (id) => request(`/expenses/${encodeURIComponent(id)}`),
        create: (data) => request('/expenses', { method: 'POST', body: JSON.stringify(data) }),
        update: (id, data) => request(`/expenses/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
        remove: (id) => request(`/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        importBulk: (payload) => request('/expenses/import/bulk', { method: 'POST', body: JSON.stringify(payload) }),
        exportRows: async (params = {}) => {
            const all = [];
            let page = 1;
            while (page <= 50) {
                const res = await request(`/expenses${toQueryString({ ...params, page, limit: 200 })}`);
                all.push(...(res.data || []));
                if (!res.meta?.hasNext) break;
                page++;
            }
            return { data: all };
        },
        exportCsvUrl: (params) => `${API_BASE}/expenses/export/csv${toQueryString({ ...params, workspace: getLocalDataMode() })}`,
    },

    plans: {
        get: (monthKey) => request(`/plans/${encodeURIComponent(monthKey)}`),
        save: (monthKey, data) => request(`/plans/${encodeURIComponent(monthKey)}`, { method: 'PUT', body: JSON.stringify(data) }),
        autoPlan: (monthKey, data) => request(`/plans/${encodeURIComponent(monthKey)}/auto-plan`, { method: 'POST', body: JSON.stringify(data) }),
        copyPrevious: (monthKey) => request(`/plans/${encodeURIComponent(monthKey)}/copy-previous`, { method: 'POST' }),
        applyRecurring: (monthKey) => request(`/plans/${encodeURIComponent(monthKey)}/apply-recurring`, { method: 'POST' }),
        addItem: (monthKey, data) => request(`/plans/${encodeURIComponent(monthKey)}/items`, { method: 'POST', body: JSON.stringify(data) }),
        updateItem: (monthKey, itemId, data) =>
            request(`/plans/${encodeURIComponent(monthKey)}/items/${encodeURIComponent(itemId)}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),
        markPaid: (monthKey, itemId, data) =>
            request(`/plans/${encodeURIComponent(monthKey)}/items/${encodeURIComponent(itemId)}/mark-paid`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        removeItem: (monthKey, itemId) =>
            request(`/plans/${encodeURIComponent(monthKey)}/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' }),
    },

    future: {
        forecast: () => request('/future/forecast'),
        list: (params) => request(`/future${toQueryString(params)}`),
        create: (data) => request('/future', { method: 'POST', body: JSON.stringify(data) }),
        update: (id, data) => request(`/future/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
        convert: (id, data = {}) => request(`/future/${encodeURIComponent(id)}/convert`, { method: 'POST', body: JSON.stringify(data) }),
        copyToBudget: (data) => request('/future/copy-to-budget', { method: 'POST', body: JSON.stringify(data) }),
        remove: (id) => request(`/future/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },

    recurring: {
        list: () => request('/recurring'),
        create: (data) => request('/recurring', { method: 'POST', body: JSON.stringify(data) }),
        update: (id, data) => request(`/recurring/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
        remove: (id) => request(`/recurring/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    },

    insights: {
        dashboard: (month) => request(`/insights/dashboard${toQueryString({ month })}`),
        report: (month) => request(`/insights${toQueryString({ month })}`),
        wallets: (month) => request(`/insights/wallets${toQueryString({ month })}`),
        notifications: (month) => request(`/insights/notifications${toQueryString({ month })}`),
    },

    settings: {
        get: () => request('/settings'),
        update: (data) => request('/settings', { method: 'PUT', body: JSON.stringify(data) }),
    },

    backup: {
        stats: () => request('/backup/stats'),
        exportAll: () => request('/backup/export'),
        importAll: (payload) => request('/backup/import', { method: 'POST', body: JSON.stringify(payload) }),
        resetAll: () => request('/backup/reset', { method: 'POST' }),
        seedDemo: () => request('/backup/seed-demo', { method: 'POST' }),
    },

    splits: {
        listGroups: () => request('/splits/groups'),
        getGroup: (id) => request(`/splits/groups/${encodeURIComponent(id)}`),
        createGroup: (data) => request('/splits/groups', { method: 'POST', body: JSON.stringify(data) }),
        deleteGroup: (id) => request(`/splits/groups/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        addMember: (groupId, data) => request(`/splits/groups/${encodeURIComponent(groupId)}/members`, { method: 'POST', body: JSON.stringify(data) }),
        addExpense: (groupId, data) => request(`/splits/groups/${encodeURIComponent(groupId)}/expenses`, { method: 'POST', body: JSON.stringify(data) }),
        deleteExpense: (groupId, expId) => request(`/splits/groups/${encodeURIComponent(groupId)}/expenses/${encodeURIComponent(expId)}`, { method: 'DELETE' }),
        verifyShare: (expId, shareId, data) =>
            request(`/splits/expenses/${encodeURIComponent(expId)}/shares/${encodeURIComponent(shareId)}/verify`, {
                method: 'POST',
                body: JSON.stringify(data),
            }),
        recordSettlement: (groupId, data) => request(`/splits/groups/${encodeURIComponent(groupId)}/settlements`, { method: 'POST', body: JSON.stringify(data) }),
        settlePreview: (groupIds, expenseIds) =>
            request('/splits/settle-preview', { method: 'POST', body: JSON.stringify({ groupIds, expenseIds }) }),
    },

    events: {
        templates: () => request('/events/templates'),
        list: () => request('/events'),
        get: (id) => request(`/events/${encodeURIComponent(id)}`),
        create: (data) => request('/events', { method: 'POST', body: JSON.stringify(data) }),
        update: (id, data) => request(`/events/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }),
        remove: (id) => request(`/events/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        addBudgetItem: (eventId, data) => request(`/events/${encodeURIComponent(eventId)}/budget`, { method: 'POST', body: JSON.stringify(data) }),
        updateBudgetItem: (eventId, itemId, data) =>
            request(`/events/${encodeURIComponent(eventId)}/budget/${encodeURIComponent(itemId)}`, {
                method: 'PATCH',
                body: JSON.stringify(data),
            }),
        deleteBudgetItem: (eventId, itemId) =>
            request(`/events/${encodeURIComponent(eventId)}/budget/${encodeURIComponent(itemId)}`, { method: 'DELETE' }),
        addGuest: (eventId, data) => request(`/events/${encodeURIComponent(eventId)}/guests`, { method: 'POST', body: JSON.stringify(data) }),
        updateGuestRsvp: (eventId, guestId, rsvpStatus) =>
            request(`/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`, {
                method: 'PATCH',
                body: JSON.stringify({ rsvpStatus }),
            }),
        deleteGuest: (eventId, guestId) =>
            request(`/events/${encodeURIComponent(eventId)}/guests/${encodeURIComponent(guestId)}`, { method: 'DELETE' }),
        addTask: (eventId, data) => request(`/events/${encodeURIComponent(eventId)}/tasks`, { method: 'POST', body: JSON.stringify(data) }),
        toggleTask: (eventId, taskId, completed) =>
            request(`/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}`, {
                method: 'PATCH',
                body: JSON.stringify({ completed }),
            }),
        deleteTask: (eventId, taskId) =>
            request(`/events/${encodeURIComponent(eventId)}/tasks/${encodeURIComponent(taskId)}`, { method: 'DELETE' }),
        syncSplitwise: (eventId) => request(`/events/${encodeURIComponent(eventId)}/sync-splitwise`, { method: 'POST' }),
    },

    collabNotifications: {
        list: () => request('/notifications/collab'),
        markRead: (id) => request(`/notifications/collab/${encodeURIComponent(id)}/read`, { method: 'POST' }),
        markAllRead: () => request('/notifications/collab/read-all', { method: 'POST' }),
    },

    reports: {
        listShared: () => request('/reports/shared'),
        share: (data) => request('/reports/share', { method: 'POST', body: JSON.stringify(data) }),
        getPublic: (token) => request(`/reports/public/${encodeURIComponent(token)}`),
        revoke: (token) => request(`/reports/shared/${encodeURIComponent(token)}`, { method: 'DELETE' }),
    },
};

export const api = IS_DEMO_MODE ? localApi : restApi;
