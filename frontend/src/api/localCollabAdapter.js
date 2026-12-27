// LocalStorage adapter for Splitwise, Event Planner, Broadcast Notifications & Shareable Reports.
// Provides 100% parity with /api/v1/splits, /api/v1/events, /api/v1/notifications/collab, /api/v1/reports
// for GitHub Pages static demo mode.

import { getTodayKey } from '../utils/format';

const COLLAB_STORAGE_KEY = 'spendwise_collab_v1';

const EVENT_TEMPLATES = [
    {
        type: 'wedding',
        label: 'Wedding / Marriage',
        emoji: '💍',
        color: '#E11D48',
        description: 'Multi-day marriage celebrations, venue, catering, decor, photography & gifting.',
        defaultBudgetTotal: 800000,
        defaultGuestTarget: 250,
        budgetItems: [
            { category: 'Venue', title: 'Banquet Hall & Mandap Booking', plannedAmount: 220000, status: 'planned' },
            { category: 'Catering', title: 'Food & Beverages (All Functions)', plannedAmount: 250000, status: 'planned' },
            { category: 'Decor', title: 'Stage, Floral & Lighting Decor', plannedAmount: 90000, status: 'planned' },
            { category: 'Photography', title: 'Candid Photo & Drone Video', plannedAmount: 85000, status: 'planned' },
            { category: 'Attire', title: 'Bridal & Groom Outfits + Jewelry', plannedAmount: 95000, status: 'planned' },
            { category: 'Invites', title: 'Digital + Printed Invitations', plannedAmount: 15000, status: 'planned' },
            { category: 'Music & DJ', title: 'Sangeet DJ & Sound System', plannedAmount: 45000, status: 'planned' },
        ],
        tasks: [
            { title: 'Finalize wedding date & auspicious muhurat', priority: 'high' },
            { title: 'Shortlist & book banquet venue', priority: 'high' },
            { title: 'Confirm catering menu & tasting', priority: 'normal' },
            { title: 'Send Save-the-Date invites', priority: 'normal' },
            { title: 'Book photographer & makeup artist', priority: 'high' },
            { title: 'Plan seating chart & guest welcome kits', priority: 'low' },
        ],
    },
    {
        type: 'birthday',
        label: 'Birthday Party',
        emoji: '🎂',
        color: '#8B5CF6',
        description: 'House or cafe birthday bash with cake, decor, food, games & return gifts.',
        defaultBudgetTotal: 25000,
        defaultGuestTarget: 25,
        budgetItems: [
            { category: 'Food & Drinks', title: 'Snacks, Dinner & Mocktails', plannedAmount: 12000, status: 'planned' },
            { category: 'Cake', title: 'Custom Theme Birthday Cake', plannedAmount: 3500, status: 'planned' },
            { category: 'Decor', title: 'Balloons, Backdrop & Fairy Lights', plannedAmount: 4000, status: 'planned' },
            { category: 'Gifts', title: 'Return Gifts / Goodie Bags', plannedAmount: 3500, status: 'planned' },
            { category: 'Activities', title: 'Games, Props & Music Speaker', plannedAmount: 2000, status: 'planned' },
        ],
        tasks: [
            { title: 'Choose theme & finalize guest list', priority: 'high' },
            { title: 'Order custom cake 3 days ahead', priority: 'high' },
            { title: 'Buy balloons & table decor', priority: 'normal' },
            { title: 'Confirm RSVP headcount for food', priority: 'normal' },
        ],
    },
    {
        type: 'ceremonial',
        label: 'Ceremonial / Puja / Festival',
        emoji: '🪔',
        color: '#D97706',
        description: 'Festivals, puja ceremonies, havan, Diwali/Holi/Eid gatherings & prasad.',
        defaultBudgetTotal: 40000,
        defaultGuestTarget: 60,
        budgetItems: [
            { category: 'Puja Items', title: 'Pandit Ji Dakshina & Samagri', plannedAmount: 7000, status: 'planned' },
            { category: 'Food & Prasad', title: 'Bhog, Sweets & Community Meal', plannedAmount: 18000, status: 'planned' },
            { category: 'Decor', title: 'Marigold Garlands, Diyas & Rangoli', plannedAmount: 6500, status: 'planned' },
            { category: 'Seating', title: 'Chairs, Carpets & Tent Setup', plannedAmount: 5500, status: 'planned' },
            { category: 'Gifts', title: 'Festival Hampers / Shagun', plannedAmount: 3000, status: 'planned' },
        ],
        tasks: [
            { title: 'Book Pandit / Priest & confirm timing', priority: 'high' },
            { title: 'Purchase puja samagri & fresh flowers', priority: 'high' },
            { title: 'Arrange prasad & festive sweets', priority: 'normal' },
            { title: 'Coordinate family arrival times', priority: 'low' },
        ],
    },
    {
        type: 'kitty_party',
        label: 'Kitty Party',
        emoji: '☕',
        color: '#EC4899',
        description: 'Monthly kitty get-together with pooled contribution, cafe bill, games & prizes.',
        defaultBudgetTotal: 15000,
        defaultGuestTarget: 15,
        budgetItems: [
            { category: 'Venue & Food', title: 'Cafe Buffet / High-Tea Package', plannedAmount: 9500, status: 'planned' },
            { category: 'Games & Prizes', title: 'Tambola Tickets & Winner Gifts', plannedAmount: 2500, status: 'planned' },
            { category: 'Decor', title: 'Table Centerpieces & Dress Code Props', plannedAmount: 1500, status: 'planned' },
            { category: 'Return Gifts', title: 'Mini Favor Pouches', plannedAmount: 1500, status: 'planned' },
        ],
        tasks: [
            { title: 'Collect monthly kitty pool contributions', priority: 'high' },
            { title: 'Reserve cafe table & confirm menu', priority: 'normal' },
            { title: 'Prepare 2 fun games + tambola sheets', priority: 'normal' },
            { title: 'Share theme & dress code on WhatsApp', priority: 'low' },
        ],
    },
    {
        type: 'anniversary',
        label: 'Anniversary / Engagement',
        emoji: '🥂',
        color: '#0D9488',
        description: 'Milestone anniversary dinner, ring ceremony, floral styling & photography.',
        defaultBudgetTotal: 85000,
        defaultGuestTarget: 50,
        budgetItems: [
            { category: 'Venue & Dinner', title: 'Private Dining / Lawn Package', plannedAmount: 45000, status: 'planned' },
            { category: 'Decor', title: 'Floral Arch & Candlelight Setup', plannedAmount: 18000, status: 'planned' },
            { category: 'Cake', title: 'Tiered Celebration Cake', plannedAmount: 5000, status: 'planned' },
            { category: 'Photography', title: 'Evening Event Photographer', plannedAmount: 12000, status: 'planned' },
            { category: 'Music', title: 'Live Acoustic Duo / Playlist', plannedAmount: 5000, status: 'planned' },
        ],
        tasks: [
            { title: 'Confirm venue & dinner menu', priority: 'high' },
            { title: 'Prepare photo slideshow / memory reel', priority: 'normal' },
            { title: 'Confirm flower arrangement & cake delivery', priority: 'normal' },
        ],
    },
    {
        type: 'housewarming',
        label: 'Housewarming (Griha Pravesh)',
        emoji: '🏡',
        color: '#2563EB',
        description: 'New home blessing, puja, brunch/lunch catering & neighbor welcome.',
        defaultBudgetTotal: 60000,
        defaultGuestTarget: 45,
        budgetItems: [
            { category: 'Puja', title: 'Vastu Puja & Samagri', plannedAmount: 9000, status: 'planned' },
            { category: 'Catering', title: 'Traditional Lunch & Desserts', plannedAmount: 32000, status: 'planned' },
            { category: 'Decor', title: 'Toran, Flowers & Entrance Lamps', plannedAmount: 7000, status: 'planned' },
            { category: 'Gifts', title: 'Guest Return Gifts / Sweets Box', plannedAmount: 8000, status: 'planned' },
            { category: 'Housekeeping', title: 'Pre-event Deep Cleaning', plannedAmount: 4000, status: 'planned' },
        ],
        tasks: [
            { title: 'Schedule deep cleaning 2 days before', priority: 'high' },
            { title: 'Confirm catering headcount', priority: 'high' },
            { title: 'Invite neighbors & family', priority: 'normal' },
        ],
    },
    {
        type: 'custom',
        label: 'Custom Event',
        emoji: '🎉',
        color: '#4F46E5',
        description: 'Plan any reunion, farewell, workshop, corporate offsite or family get-together.',
        defaultBudgetTotal: 30000,
        defaultGuestTarget: 30,
        budgetItems: [
            { category: 'Venue', title: 'Main Venue / Booking', plannedAmount: 12000, status: 'planned' },
            { category: 'Food', title: 'Refreshments & Catering', plannedAmount: 12000, status: 'planned' },
            { category: 'Logistics', title: 'Decor, Supplies & Misc', plannedAmount: 6000, status: 'planned' },
        ],
        tasks: [
            { title: 'Define event goal, date & budget', priority: 'high' },
            { title: 'Share invite & collect RSVPs', priority: 'normal' },
        ],
    },
];

const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const normEmail = (e) => String(e || '').trim().toLowerCase();
const todayKey = () => getTodayKey();
const toCents = (n) => Math.round((Number(n) || 0) * 100);
const getCollabStorageKey = (user) => {
    const ns = user?.id || user?.userId || normEmail(user?.email) || 'demo';
    return `${COLLAB_STORAGE_KEY}_${ns}`;
};
const personKeyOf = (name, email) => (normEmail(email) ? `email:${normEmail(email)}` : `name:${String(name || '').trim().toLowerCase()}`);
const ok = (data) => Promise.resolve({ data });
const fail = (msg) => Promise.reject(new Error(msg));

function getActor(getSessionUser) {
    const u = getSessionUser?.();
    if (u?.email) return { name: u.name || 'You', email: normEmail(u.email) };
    return { name: 'You', email: 'guest@spendwise.demo' };
}

function computeShares(amount, method, allocations) {
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
        throw new Error('Expense amount must be a positive number.');
    }
    const totalPaise = Math.round(numAmount * 100);
    if (!allocations.length) throw new Error('Select at least one member to split with.');
    if (method === 'equal') {
        const base = Math.floor(totalPaise / allocations.length);
        let rem = totalPaise - base * allocations.length;
        return allocations.map((a) => {
            const p = base + (rem > 0 ? 1 : 0);
            if (rem > 0) rem--;
            return { memberId: a.memberId, shareInput: 1, amount: p / 100 };
        });
    }
    for (const a of allocations) {
        const v = Number(a.value);
        if (!Number.isFinite(v) || v < 0) {
            throw new Error('Allocation values must be non-negative finite numbers.');
        }
    }
    if (method === 'exact') {
        const res = allocations.map((a) => ({ memberId: a.memberId, shareInput: round2(a.value), amount: round2(a.value) }));
        const sumCents = res.reduce((s, r) => s + toCents(r.amount), 0);
        if (Math.abs(sumCents - totalPaise) > 1) throw new Error(`Exact shares (${round2(sumCents / 100)}) must equal total (${round2(numAmount)}).`);
        return res;
    }
    if (method === 'percent') {
        const sumPct = allocations.reduce((s, a) => s + Number(a.value), 0);
        if (Math.abs(sumPct - 100) > 0.05) throw new Error(`Percentages (${round2(sumPct)}%) must add up to 100%.`);
        let used = 0;
        return allocations.map((a, i) => {
            const p = i === allocations.length - 1 ? totalPaise - used : Math.round((totalPaise * Number(a.value)) / 100);
            used += p;
            return { memberId: a.memberId, shareInput: round2(a.value), amount: p / 100 };
        });
    }
    // shares
    const totalWeight = allocations.reduce((s, a) => s + Number(a.value), 0);
    if (totalWeight <= 0) throw new Error('Total shares must be greater than 0.');
    let used = 0;
    return allocations.map((a, i) => {
        const w = Number(a.value);
        const p = i === allocations.length - 1 ? totalPaise - used : Math.round((totalPaise * w) / totalWeight);
        used += p;
        return { memberId: a.memberId, shareInput: round2(w), amount: p / 100 };
    });
}

function simplifyDebts(balances) {
    const creditors = balances.filter((b) => toCents(b.net) > 0).map((b) => ({ ...b, netCents: toCents(b.net) })).sort((a, b) => b.netCents - a.netCents);
    const debtors = balances.filter((b) => toCents(b.net) < 0).map((b) => ({ ...b, netCents: Math.abs(toCents(b.net)) })).sort((a, b) => b.netCents - a.netCents);
    const transfers = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
        const amtCents = Math.min(debtors[i].netCents, creditors[j].netCents);
        if (amtCents > 0) {
            transfers.push({
                fromKey: debtors[i].personKey,
                fromName: debtors[i].name,
                fromEmail: debtors[i].email,
                toKey: creditors[j].personKey,
                toName: creditors[j].name,
                toEmail: creditors[j].email,
                amount: amtCents / 100,
            });
        }
        debtors[i].netCents -= amtCents;
        creditors[j].netCents -= amtCents;
        if (debtors[i].netCents <= 0) i++;
        if (creditors[j].netCents <= 0) j++;
    }
    return transfers;
}

function createSeededCollab() {
    const now = new Date().toISOString();
    const goaId = 'demo-goa-trip';
    const flatId = 'demo-flat-402';
    const mYou = { id: 'm-g-you', name: 'You', email: 'guest@spendwise.demo', phone: '', role: 'organizer' };
    const mAarav = { id: 'm-g-aarav', name: 'Aarav', email: 'aarav@demo.local', phone: '', role: 'member' };
    const mPriya = { id: 'm-g-priya', name: 'Priya', email: 'priya@demo.local', phone: '', role: 'member' };
    const mRohan = { id: 'm-g-rohan', name: 'Rohan', email: 'rohan@demo.local', phone: '', role: 'member' };

    const fYou = { id: 'm-f-you', name: 'You', email: 'guest@spendwise.demo', phone: '', role: 'organizer' };
    const fAarav = { id: 'm-f-aarav', name: 'Aarav', email: 'aarav@demo.local', phone: '', role: 'member' };
    const fKabir = { id: 'm-f-kabir', name: 'Kabir', email: 'kabir@demo.local', phone: '', role: 'member' };

    const mkShares = (expId, amount, members, paidById) =>
        computeShares(amount, 'equal', members.map((m) => ({ memberId: m.id }))).map((s) => {
            const mem = members.find((m) => m.id === s.memberId);
            return {
                id: uid(),
                expenseId: expId,
                memberId: s.memberId,
                memberName: mem?.name || 'Member',
                memberEmail: mem?.email || '',
                shareInput: s.shareInput,
                amount: s.amount,
                verificationStatus: s.memberId === paidById ? 'verified' : 'pending',
                verificationNote: '',
                verifiedAt: s.memberId === paidById ? now : null,
            };
        });

    const goaExp1 = 'exp-goa-villa';
    const goaExp2 = 'exp-goa-dinner';
    const flatExp1 = 'exp-flat-rent';
    const flatExp2 = 'exp-flat-wifi';

    const futureDate = (days) => {
        const d = new Date();
        d.setDate(d.getDate() + days);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    const weddingTpl = EVENT_TEMPLATES[0];
    const kittyTpl = EVENT_TEMPLATES[3];

    return {
        groups: [
            {
                id: goaId,
                name: 'Goa Beach Trip',
                type: 'trip',
                currency: 'INR',
                description: '4-day friends trip to North Goa',
                color: '#0D9488',
                linkedEventId: null,
                createdByEmail: 'guest@spendwise.demo',
                createdByName: 'You',
                createdAt: now,
                members: [mYou, mAarav, mPriya, mRohan],
                expenses: [
                    {
                        id: goaExp1,
                        groupId: goaId,
                        title: 'Candolim Villa Booking',
                        amount: 16000,
                        category: 'bills',
                        paidByMemberId: mYou.id,
                        paidByName: 'You',
                        paidByEmail: 'guest@spendwise.demo',
                        splitMethod: 'equal',
                        date: todayKey(),
                        notes: '3 nights Airbnb',
                        createdByEmail: 'guest@spendwise.demo',
                        createdAt: now,
                        shares: mkShares(goaExp1, 16000, [mYou, mAarav, mPriya, mRohan], mYou.id),
                    },
                    {
                        id: goaExp2,
                        groupId: goaId,
                        title: 'Beach Shack Dinner & Drinks',
                        amount: 4800,
                        category: 'food',
                        paidByMemberId: mAarav.id,
                        paidByName: 'Aarav',
                        paidByEmail: 'aarav@demo.local',
                        splitMethod: 'equal',
                        date: todayKey(),
                        notes: 'Thalassa sunset dinner',
                        createdByEmail: 'aarav@demo.local',
                        createdAt: now,
                        shares: mkShares(goaExp2, 4800, [mYou, mAarav, mPriya, mRohan], mAarav.id),
                    },
                ],
                settlements: [],
            },
            {
                id: flatId,
                name: 'Flat 402 Roommates',
                type: 'room',
                currency: 'INR',
                description: 'Monthly shared flat rent, utilities & Wi-Fi',
                color: '#2563EB',
                linkedEventId: null,
                createdByEmail: 'guest@spendwise.demo',
                createdByName: 'You',
                createdAt: now,
                members: [fYou, fAarav, fKabir],
                expenses: [
                    {
                        id: flatExp1,
                        groupId: flatId,
                        title: 'Apartment Rent',
                        amount: 36000,
                        category: 'bills',
                        paidByMemberId: fAarav.id,
                        paidByName: 'Aarav',
                        paidByEmail: 'aarav@demo.local',
                        splitMethod: 'equal',
                        date: todayKey(),
                        notes: 'Monthly flat rent',
                        createdByEmail: 'aarav@demo.local',
                        createdAt: now,
                        shares: mkShares(flatExp1, 36000, [fYou, fAarav, fKabir], fAarav.id),
                    },
                    {
                        id: flatExp2,
                        groupId: flatId,
                        title: 'Fiber Wi-Fi & Electricity',
                        amount: 4200,
                        category: 'bills',
                        paidByMemberId: fYou.id,
                        paidByName: 'You',
                        paidByEmail: 'guest@spendwise.demo',
                        splitMethod: 'equal',
                        date: todayKey(),
                        notes: 'Airtel Xstream + BESCOM',
                        createdByEmail: 'guest@spendwise.demo',
                        createdAt: now,
                        shares: mkShares(flatExp2, 4200, [fYou, fAarav, fKabir], fYou.id),
                    },
                ],
                settlements: [],
            },
        ],
        events: [
            {
                id: 'demo-wedding',
                title: "Riya's Wedding Celebration",
                type: 'wedding',
                eventDate: futureDate(65),
                location: 'Grand Hyatt Lawn, Jaipur',
                guestTarget: 250,
                budgetTotal: 800000,
                currency: 'INR',
                color: weddingTpl.color,
                description: '3-day family marriage event with Haldi, Sangeet & Reception',
                linkedSplitGroupId: null,
                createdByEmail: 'guest@spendwise.demo',
                createdByName: 'You',
                createdAt: now,
                members: [
                    { id: uid(), name: 'You', email: 'guest@spendwise.demo', role: 'organizer' },
                    { id: uid(), name: 'Neha', email: 'neha@demo.local', role: 'co-host' },
                ],
                budgetItems: weddingTpl.budgetItems.map((b, i) => ({
                    id: uid(),
                    ...b,
                    actualAmount: i === 0 ? 110000 : 0,
                    advanceAmount: i === 0 ? 50000 : 0,
                    advancePaidDate: i === 0 ? todayKey() : null,
                    advanceMode: 'upi',
                    dueDate: i === 0 ? futureDate(30) : null,
                    status: i === 0 ? 'deposit_paid' : 'planned',
                    vendorName: i === 0 ? 'Royal Heritage Banquet' : '',
                    vendorPhone: i === 0 ? '+91 98200 11223' : '',
                    vendorEmail: i === 0 ? 'bookings@royalheritage.in' : '',
                    vendorAddress: i === 0 ? 'Civil Lines, Jaipur' : '',
                    lineItems:
                        i === 0
                            ? [
                                  { id: uid(), name: 'Main Lawn Booking (2 days)', qty: 1, unitPrice: 140000, notes: 'Includes backup generator' },
                                  { id: uid(), name: 'AC Banquet Hall', qty: 1, unitPrice: 55000, notes: 'Sangeet night' },
                                  { id: uid(), name: 'Valet Parking & Security', qty: 1, unitPrice: 25000, notes: '6 staff members' },
                              ]
                            : [],
                    assignedTo: i === 0 ? 'You' : '',
                    notes: i === 0 ? 'Token paid — confirm stage lighting 15 days before.' : '',
                })),
                guests: [
                    { id: uid(), name: 'Sharma Family', email: '', phone: '', groupTag: 'Family', plusOnes: 3, rsvpStatus: 'confirmed', notes: '' },
                    { id: uid(), name: 'Ananya Verma', email: '', phone: '', groupTag: 'Friends', plusOnes: 1, rsvpStatus: 'confirmed', notes: '' },
                    { id: uid(), name: 'Vikram Patel', email: '', phone: '', groupTag: 'Colleagues', plusOnes: 1, rsvpStatus: 'maybe', notes: '' },
                ],
                tasks: weddingTpl.tasks.map((t, i) => ({
                    id: uid(),
                    ...t,
                    dueDate: null,
                    assignedTo: 'You',
                    completed: i === 0,
                })),
            },
            {
                id: 'demo-kitty',
                title: 'December Kitty Party',
                type: 'kitty_party',
                eventDate: futureDate(12),
                location: 'Third Wave Coffee Lounge',
                guestTarget: 15,
                budgetTotal: 15000,
                currency: 'INR',
                color: kittyTpl.color,
                description: 'Winter theme kitty party with tambola & high-tea',
                linkedSplitGroupId: null,
                createdByEmail: 'guest@spendwise.demo',
                createdByName: 'You',
                createdAt: now,
                members: [
                    { id: uid(), name: 'You', email: 'guest@spendwise.demo', role: 'organizer' },
                    { id: uid(), name: 'Meera', email: 'meera@demo.local', role: 'co-host' },
                ],
                budgetItems: kittyTpl.budgetItems.map((b) => ({
                    id: uid(),
                    ...b,
                    actualAmount: 0,
                    vendorName: '',
                    vendorPhone: '',
                    assignedTo: '',
                    notes: '',
                })),
                guests: [
                    { id: uid(), name: 'Meera', email: '', phone: '', groupTag: 'Friends', plusOnes: 0, rsvpStatus: 'confirmed', notes: '' },
                    { id: uid(), name: 'Kavya', email: '', phone: '', groupTag: 'Friends', plusOnes: 0, rsvpStatus: 'confirmed', notes: '' },
                    { id: uid(), name: 'Sonal', email: '', phone: '', groupTag: 'Friends', plusOnes: 0, rsvpStatus: 'invited', notes: '' },
                ],
                tasks: kittyTpl.tasks.map((t) => ({ id: uid(), ...t, dueDate: null, assignedTo: '', completed: false })),
            },
        ],
        notifications: [
            {
                id: uid(),
                recipientEmail: 'guest@spendwise.demo',
                level: 'info',
                title: 'New split expense in Goa Beach Trip',
                message: 'Aarav paid ₹4,800 for Beach Shack Dinner & Drinks. Verify your share.',
                entityType: 'split_expense',
                entityId: goaExp2,
                actionPath: `/splits?group=${goaId}`,
                actionLabel: 'Verify Share',
                isRead: false,
                createdAt: now,
            },
            {
                id: uid(),
                recipientEmail: 'guest@spendwise.demo',
                level: 'info',
                title: 'Flat 402 rent posted',
                message: 'Aarav paid ₹36,000 for Apartment Rent. Cross-group settle ready.',
                entityType: 'split_expense',
                entityId: flatExp1,
                actionPath: `/splits?group=${flatId}`,
                actionLabel: 'View Split',
                isRead: false,
                createdAt: now,
            },
        ],
        reports: [],
    };
}

function loadCollabByKey(key, isGuest) {
    try {
        const raw = localStorage.getItem(key);
        if (raw) return JSON.parse(raw);
    } catch {
        // ignore
    }
    const seed = isGuest ? createSeededCollab() : { groups: [], events: [], notifications: [], reports: [] };
    saveCollabByKey(key, seed);
    return seed;
}

function saveCollabByKey(key, state) {
    try {
        localStorage.setItem(key, JSON.stringify(state));
    } catch {
        // ignore
    }
}

function computeBalances(state, groupIds, expenseIds) {
    const ledger = new Map();
    const ensure = (name, email) => {
        const key = personKeyOf(name, email);
        if (!ledger.has(key)) {
            ledger.set(key, { personKey: key, name, email: normEmail(email), paid: 0, owed: 0, settledIn: 0, settledOut: 0, net: 0 });
        }
        return ledger.get(key);
    };
    const expSet = expenseIds && expenseIds.length ? new Set(expenseIds) : null;
    let totalIncluded = 0;
    let expenseCount = 0;
    for (const gid of groupIds) {
        const g = state.groups.find((x) => x.id === gid);
        if (!g) continue;
        const mMap = new Map(g.members.map((m) => [m.id, m]));
        for (const m of g.members) ensure(m.name, m.email);
        for (const e of g.expenses) {
            if (expSet && !expSet.has(e.id)) continue;
            totalIncluded += Number(e.amount) || 0;
            expenseCount++;
            const payer = mMap.get(e.paidByMemberId);
            if (payer) ensure(payer.name, payer.email).paid += Number(e.amount) || 0;
            for (const s of e.shares) {
                const mem = mMap.get(s.memberId);
                if (mem) ensure(mem.name, mem.email).owed += Number(s.amount) || 0;
            }
        }
        if (!expSet) {
            for (const st of g.settlements) {
                const fm = mMap.get(st.fromMemberId);
                const tm = mMap.get(st.toMemberId);
                if (fm) ensure(fm.name, fm.email).settledOut += Number(st.amount) || 0;
                if (tm) ensure(tm.name, tm.email).settledIn += Number(st.amount) || 0;
            }
        }
    }
    const balances = [...ledger.values()].map((b) => ({
        ...b,
        paid: round2(b.paid),
        owed: round2(b.owed),
        settledIn: round2(b.settledIn),
        settledOut: round2(b.settledOut),
        net: round2(b.paid - b.owed + b.settledOut - b.settledIn),
    }));
    const transfers = simplifyDebts(balances);
    return { balances, transfers, totalIncluded: round2(totalIncluded), expenseCount };
}

function hydrateGroup(state, g) {
    const { balances, transfers } = computeBalances(state, [g.id]);
    const totalSpent = round2(g.expenses.reduce((s, e) => s + Number(e.amount || 0), 0));
    const expenses = g.expenses.map((e) => ({
        ...e,
        verifiedCount: e.shares.filter((s) => s.verificationStatus === 'verified').length,
        disputedCount: e.shares.filter((s) => s.verificationStatus === 'disputed').length,
    }));
    return { ...g, totalSpent, expenses, balances, transfers };
}

function hydrateEvent(e) {
    const budgetItems = (e.budgetItems || []).map((b) => {
        const plannedAmount = round2(b.plannedAmount || 0);
        const actualAmount = round2(b.actualAmount || 0);
        const advanceAmount = round2(b.advanceAmount || 0);
        const lineItems = Array.isArray(b.lineItems) ? b.lineItems : [];
        const lineItemsTotal = round2(lineItems.reduce((s, it) => s + (Number(it.qty) || 1) * (Number(it.unitPrice) || 0), 0));
        const effectiveTotal = actualAmount > 0 ? actualAmount : plannedAmount;
        return {
            ...b,
            plannedAmount,
            actualAmount,
            advanceAmount,
            advancePaidDate: b.advancePaidDate || null,
            advanceMode: b.advanceMode || 'upi',
            dueDate: b.dueDate || null,
            vendorName: b.vendorName || '',
            vendorPhone: b.vendorPhone || '',
            vendorEmail: b.vendorEmail || '',
            vendorAddress: b.vendorAddress || '',
            lineItems,
            lineItemsTotal,
            balanceDue: round2(Math.max(0, effectiveTotal - advanceAmount)),
        };
    });
    const totalPlanned = round2(budgetItems.reduce((s, b) => s + b.plannedAmount, 0));
    const totalActual = round2(budgetItems.reduce((s, b) => s + b.actualAmount, 0));
    const totalAdvance = round2(budgetItems.reduce((s, b) => s + b.advanceAmount, 0));
    const balanceDue = round2(budgetItems.reduce((s, b) => s + b.balanceDue, 0));
    const confirmedGuests = e.guests.filter((g) => g.rsvpStatus === 'confirmed').reduce((s, g) => s + 1 + (g.plusOnes || 0), 0);
    const totalHeadcount = e.guests.reduce((s, g) => s + 1 + (g.plusOnes || 0), 0);
    const completedTasks = e.tasks.filter((t) => t.completed).length;
    return {
        ...e,
        budgetItems,
        summary: {
            totalPlanned,
            totalActual,
            totalAdvance,
            balanceDue,
            remaining: round2((e.budgetTotal > 0 ? e.budgetTotal : totalPlanned) - totalActual),
            confirmedGuests,
            totalInvitedHeads: totalHeadcount,
            completedTasks,
            totalTasks: e.tasks.length,
        },
    };
}

export function createLocalCollabApi(getSessionUser) {
    const isGuest = () => !getSessionUser?.();
    const getKey = () => getCollabStorageKey(getSessionUser?.());
    const loadCollab = (isG) => loadCollabByKey(getKey(), isG);
    const saveCollab = (state) => saveCollabByKey(getKey(), state);
    const pushNotif = (state, actor, { title, message, level = 'info', entityType, entityId, actionPath, actionLabel }) => {
        state.notifications.unshift({
            id: uid(),
            recipientEmail: actor.email,
            level,
            title,
            message,
            entityType,
            entityId,
            actionPath,
            actionLabel,
            isRead: false,
            createdAt: new Date().toISOString(),
        });
    };

    return {
        splits: {
            listGroups: () => {
                const state = loadCollab(isGuest());
                return ok(state.groups.map((g) => hydrateGroup(state, g)));
            },
            getGroup: (id) => {
                const state = loadCollab(isGuest());
                const g = state.groups.find((x) => x.id === id);
                if (!g) return fail('Split group not found.');
                return ok(hydrateGroup(state, g));
            },
            createGroup: (input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const now = new Date().toISOString();
                const hasOwner = (input.members || []).some((m) => normEmail(m.email) === actor.email);
                const rawMembers = hasOwner
                    ? input.members
                    : [{ name: actor.name, email: actor.email, phone: '' }, ...(input.members || [])];
                const g = {
                    id: uid(),
                    name: input.name.trim(),
                    type: input.type || 'trip',
                    currency: input.currency || 'INR',
                    description: input.description || '',
                    color: input.color || '#0D9488',
                    linkedEventId: input.linkedEventId || null,
                    createdByEmail: actor.email,
                    createdByName: actor.name,
                    createdAt: now,
                    members: rawMembers.map((m, idx) => ({
                        id: uid(),
                        name: m.name.trim(),
                        email: normEmail(m.email),
                        phone: m.phone || '',
                        role: idx === 0 ? 'organizer' : 'member',
                    })),
                    expenses: [],
                    settlements: [],
                };
                state.groups.unshift(g);
                pushNotif(state, actor, {
                    title: `Split group created: ${g.name}`,
                    message: `${g.members.length} members synced & ready to track shared expenses.`,
                    entityType: 'split_group',
                    entityId: g.id,
                    actionPath: `/splits?group=${g.id}`,
                    actionLabel: 'Open Group',
                });
                saveCollab(state);
                return ok(hydrateGroup(state, g));
            },
            deleteGroup: (id) => {
                const state = loadCollab(isGuest());
                state.groups = state.groups.filter((g) => g.id !== id);
                saveCollab(state);
                return ok({ deletedId: id });
            },
            addMember: (groupId, input) => {
                const state = loadCollab(isGuest());
                const g = state.groups.find((x) => x.id === groupId);
                if (!g) throw new Error('Split group not found.');
                g.members.push({ id: uid(), name: input.name.trim(), email: normEmail(input.email), phone: input.phone || '', role: 'member' });
                saveCollab(state);
                return ok(hydrateGroup(state, g));
            },
            addExpense: (groupId, input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const g = state.groups.find((x) => x.id === groupId);
                if (!g) throw new Error('Split group not found.');
                const payer = g.members.find((m) => m.id === input.paidByMemberId);
                if (!payer) throw new Error('Payer must belong to this group.');
                let computed;
                try {
                    computed = computeShares(input.amount, input.splitMethod || 'equal', input.allocations || []);
                } catch (err) {
                    return fail(err.message);
                }
                const expId = uid();
                const now = new Date().toISOString();
                g.expenses.unshift({
                    id: expId,
                    groupId,
                    title: input.title.trim(),
                    amount: round2(input.amount),
                    category: input.category || 'others',
                    paidByMemberId: payer.id,
                    paidByName: payer.name,
                    paidByEmail: payer.email,
                    splitMethod: input.splitMethod || 'equal',
                    date: input.date || todayKey(),
                    notes: input.notes || '',
                    createdByEmail: actor.email,
                    createdAt: now,
                    shares: computed.map((s) => {
                        const mem = g.members.find((m) => m.id === s.memberId);
                        return {
                            id: uid(),
                            expenseId: expId,
                            memberId: s.memberId,
                            memberName: mem?.name || 'Member',
                            memberEmail: mem?.email || '',
                            shareInput: s.shareInput,
                            amount: s.amount,
                            verificationStatus: s.memberId === payer.id ? 'verified' : 'pending',
                            verificationNote: '',
                            verifiedAt: s.memberId === payer.id ? now : null,
                        };
                    }),
                });
                pushNotif(state, actor, {
                    title: `New split in ${g.name}`,
                    message: `${payer.name} added "${input.title.trim()}" (${round2(input.amount)}). Broadcasted to ${computed.length} members.`,
                    entityType: 'split_expense',
                    entityId: expId,
                    actionPath: `/splits?group=${groupId}`,
                    actionLabel: 'Verify Share',
                });
                saveCollab(state);
                return ok(hydrateGroup(state, g));
            },
            deleteExpense: (groupId, expId) => {
                const state = loadCollab(isGuest());
                const g = state.groups.find((x) => x.id === groupId);
                if (!g) throw new Error('Split group not found.');
                g.expenses = g.expenses.filter((e) => e.id !== expId);
                saveCollab(state);
                return ok(hydrateGroup(state, g));
            },
            verifyShare: (expId, shareId, input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                let targetGroup = null;
                for (const g of state.groups) {
                    const exp = g.expenses.find((e) => e.id === expId);
                    if (!exp) continue;
                    const share = exp.shares.find((s) => s.id === shareId);
                    if (!share) continue;
                    share.verificationStatus = input.status;
                    share.verificationNote = input.note || '';
                    share.verifiedAt = new Date().toISOString();
                    targetGroup = g;
                    pushNotif(state, actor, {
                        level: input.status === 'disputed' ? 'warning' : 'success',
                        title: input.status === 'disputed' ? `Share flagged: ${exp.title}` : `Share verified: ${exp.title}`,
                        message: input.status === 'disputed' ? `${share.memberName} requested a review${input.note ? `: "${input.note}"` : ''}` : `${share.memberName} verified their share in ${g.name}.`,
                        entityType: 'split_expense',
                        entityId: expId,
                        actionPath: `/splits?group=${g.id}`,
                        actionLabel: 'Review',
                    });
                    break;
                }
                if (!targetGroup) throw new Error('Share not found.');
                saveCollab(state);
                return ok(hydrateGroup(state, targetGroup));
            },
            recordSettlement: (groupId, input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const g = state.groups.find((x) => x.id === groupId);
                if (!g) throw new Error('Split group not found.');
                const fm = g.members.find((m) => m.id === input.fromMemberId);
                const tm = g.members.find((m) => m.id === input.toMemberId);
                if (!fm || !tm) throw new Error('Invalid members.');
                g.settlements.unshift({
                    id: uid(),
                    groupId,
                    fromMemberId: fm.id,
                    fromName: fm.name,
                    toMemberId: tm.id,
                    toName: tm.name,
                    amount: round2(input.amount),
                    date: input.date || todayKey(),
                    method: input.method || 'upi',
                    notes: input.notes || '',
                    status: 'recorded',
                    createdAt: new Date().toISOString(),
                });
                pushNotif(state, actor, {
                    level: 'success',
                    title: `Settlement recorded in ${g.name}`,
                    message: `${fm.name} paid ${tm.name} ${round2(input.amount)} via ${(input.method || 'upi').toUpperCase()}.`,
                    entityType: 'split_settlement',
                    entityId: g.id,
                    actionPath: `/splits?group=${groupId}`,
                    actionLabel: 'View Group',
                });
                saveCollab(state);
                return ok(hydrateGroup(state, g));
            },
            settlePreview: (groupIds, expenseIds) => {
                const state = loadCollab(isGuest());
                return ok(computeBalances(state, groupIds || [], expenseIds));
            },
        },
        events: {
            templates: () => ok(EVENT_TEMPLATES),
            list: () => ok(loadCollab(isGuest()).events.map(hydrateEvent)),
            get: (id) => {
                const e = loadCollab(isGuest()).events.find((x) => x.id === id);
                if (!e) return fail('Event not found.');
                return ok(hydrateEvent(e));
            },
            create: (input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const tpl = EVENT_TEMPLATES.find((t) => t.type === input.type) || EVENT_TEMPLATES[EVENT_TEMPLATES.length - 1];
                const now = new Date().toISOString();
                const ev = {
                    id: uid(),
                    title: input.title.trim(),
                    type: input.type || 'birthday',
                    eventDate: input.eventDate || todayKey(),
                    location: input.location || '',
                    guestTarget: input.guestTarget || tpl.defaultGuests || tpl.defaultGuestTarget,
                    budgetTotal: input.budgetTotal ?? tpl.defaultBudget ?? tpl.defaultBudgetTotal,
                    currency: input.currency || 'INR',
                    color: tpl.color,
                    description: input.description || '',
                    linkedSplitGroupId: null,
                    createdByEmail: actor.email,
                    createdByName: actor.name,
                    createdAt: now,
                    members: [
                        { id: uid(), name: actor.name, email: actor.email, role: 'organizer' },
                        ...(input.collaborators || []).map((c) => ({ id: uid(), name: c.name.trim(), email: normEmail(c.email), role: 'co-host' })),
                    ],
                    budgetItems:
                        input.applyTemplate !== false
                            ? tpl.budgetItems.map((b) => ({ id: uid(), ...b, actualAmount: 0, vendorName: '', vendorPhone: '', assignedTo: '', notes: '' }))
                            : [],
                    guests: [],
                    tasks:
                        input.applyTemplate !== false
                            ? tpl.tasks.map((t) => ({ id: uid(), ...t, dueDate: null, assignedTo: '', completed: false }))
                            : [],
                };
                state.events.unshift(ev);
                pushNotif(state, actor, {
                    title: `Event created: ${ev.title}`,
                    message: `Template "${tpl.label}" ready with budget, guest list & checklist.`,
                    entityType: 'event',
                    entityId: ev.id,
                    actionPath: `/events?event=${ev.id}`,
                    actionLabel: 'Open Event',
                });
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            update: (id, patch) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === id);
                if (!ev) throw new Error('Event not found.');
                Object.assign(ev, patch);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            remove: (id) => {
                const state = loadCollab(isGuest());
                state.events = state.events.filter((e) => e.id !== id);
                saveCollab(state);
                return ok({ deletedId: id });
            },
            addBudgetItem: (eventId, item) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.budgetItems.push({
                    id: uid(),
                    actualAmount: 0,
                    advanceAmount: 0,
                    advancePaidDate: null,
                    advanceMode: 'upi',
                    dueDate: null,
                    vendorName: '',
                    vendorPhone: '',
                    vendorEmail: '',
                    vendorAddress: '',
                    lineItems: [],
                    status: 'planned',
                    assignedTo: '',
                    notes: '',
                    ...item,
                });
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            updateBudgetItem: (eventId, itemId, patch) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                const it = ev.budgetItems.find((b) => b.id === itemId);
                if (it) Object.assign(it, patch);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            deleteBudgetItem: (eventId, itemId) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.budgetItems = ev.budgetItems.filter((b) => b.id !== itemId);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            addGuest: (eventId, guest) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.guests.push({ id: uid(), email: '', phone: '', groupTag: 'Family', plusOnes: 0, rsvpStatus: 'invited', notes: '', ...guest });
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            updateGuestRsvp: (eventId, guestId, rsvpStatus) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                const g = ev.guests.find((x) => x.id === guestId);
                if (g) g.rsvpStatus = rsvpStatus;
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            deleteGuest: (eventId, guestId) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.guests = ev.guests.filter((g) => g.id !== guestId);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            addTask: (eventId, task) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.tasks.push({ id: uid(), dueDate: null, assignedTo: '', priority: 'normal', completed: false, ...task });
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            toggleTask: (eventId, taskId, completed) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                const t = ev.tasks.find((x) => x.id === taskId);
                if (t) t.completed = Boolean(completed);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            deleteTask: (eventId, taskId) => {
                const state = loadCollab(isGuest());
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                ev.tasks = ev.tasks.filter((t) => t.id !== taskId);
                saveCollab(state);
                return ok(hydrateEvent(ev));
            },
            syncSplitwise: (eventId) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const ev = state.events.find((x) => x.id === eventId);
                if (!ev) throw new Error('Event not found.');
                if (ev.linkedSplitGroupId) {
                    const existing = state.groups.find((g) => g.id === ev.linkedSplitGroupId);
                    if (existing) return ok({ group: hydrateGroup(state, existing), created: false });
                }
                const gid = uid();
                const members = ev.members.map((m, idx) => ({ id: uid(), name: m.name, email: m.email, phone: '', role: idx === 0 ? 'organizer' : 'member' }));
                const org = members[0];
                const expenses = ev.budgetItems
                    .filter((b) => Number(b.actualAmount) > 0)
                    .map((b) => {
                        const eid = uid();
                        return {
                            id: eid,
                            groupId: gid,
                            title: b.title,
                            amount: round2(b.actualAmount),
                            category: 'entertainment',
                            paidByMemberId: org.id,
                            paidByName: org.name,
                            paidByEmail: org.email,
                            splitMethod: 'equal',
                            date: ev.eventDate,
                            notes: b.vendorName ? `Vendor: ${b.vendorName}` : 'Synced from Event Planner',
                            createdByEmail: actor.email,
                            createdAt: new Date().toISOString(),
                            shares: computeShares(b.actualAmount, 'equal', members.map((m) => ({ memberId: m.id }))).map((s) => {
                                const mem = members.find((m) => m.id === s.memberId);
                                return {
                                    id: uid(),
                                    expenseId: eid,
                                    memberId: s.memberId,
                                    memberName: mem?.name || 'Member',
                                    memberEmail: mem?.email || '',
                                    shareInput: s.shareInput,
                                    amount: s.amount,
                                    verificationStatus: s.memberId === org.id ? 'verified' : 'pending',
                                    verificationNote: '',
                                    verifiedAt: null,
                                };
                            }),
                        };
                    });
                const g = {
                    id: gid,
                    name: `${ev.title} (Event Split)`,
                    type: 'event',
                    currency: ev.currency,
                    description: `Auto-linked from Event Planner (${ev.eventDate})`,
                    color: ev.color,
                    linkedEventId: ev.id,
                    createdByEmail: actor.email,
                    createdByName: actor.name,
                    createdAt: new Date().toISOString(),
                    members,
                    expenses,
                    settlements: [],
                };
                state.groups.unshift(g);
                ev.linkedSplitGroupId = gid;
                pushNotif(state, actor, {
                    level: 'success',
                    title: `Event synced to Splitwise`,
                    message: `${ev.title} linked with ${expenses.length} paid items.`,
                    entityType: 'split_group',
                    entityId: gid,
                    actionPath: `/splits?group=${gid}`,
                    actionLabel: 'Open Split',
                });
                saveCollab(state);
                return ok({ group: hydrateGroup(state, g), created: true });
            },
        },
        collabNotifications: {
            list: () => {
                const state = loadCollab(isGuest());
                return ok(state.notifications.slice(0, 40));
            },
            markRead: (id) => {
                const state = loadCollab(isGuest());
                const n = state.notifications.find((x) => x.id === id);
                if (n) n.isRead = true;
                saveCollab(state);
                return ok({ id, isRead: true });
            },
            markAllRead: () => {
                const state = loadCollab(isGuest());
                for (const n of state.notifications) n.isRead = true;
                saveCollab(state);
                return ok({ ok: true });
            },
        },
        reports: {
            listShared: () => ok(loadCollab(isGuest()).reports),
            share: (input) => {
                const state = loadCollab(isGuest());
                const actor = getActor(getSessionUser);
                const token = uid().replace(/-/g, '').slice(0, 20);
                const now = new Date();
                const expiresAt = input.expiresInDays ? new Date(now.getTime() + input.expiresInDays * 86400000).toISOString() : null;
                const rec = {
                    token,
                    reportType: input.reportType,
                    title: input.title,
                    subtitle: input.subtitle || '',
                    createdByName: actor.name,
                    viewsCount: 0,
                    expiresAt,
                    revoked: false,
                    createdAt: now.toISOString(),
                    payload: input.payload,
                };
                state.reports.unshift(rec);
                saveCollab(state);
                return ok({ token, reportType: rec.reportType, title: rec.title, subtitle: rec.subtitle, expiresAt, createdAt: rec.createdAt });
            },
            getPublic: (token) => {
                const state = loadCollab(isGuest());
                const r = state.reports.find((x) => x.token === token && !x.revoked);
                if (!r) return fail('This shared report link is invalid or has been revoked.');
                if (r.expiresAt && new Date(r.expiresAt).getTime() <= Date.now()) {
                    return fail('This shared report link has expired.');
                }
                r.viewsCount += 1;
                saveCollab(state);
                return ok(r);
            },
            revoke: (token) => {
                const state = loadCollab(isGuest());
                const r = state.reports.find((x) => x.token === token);
                if (r) r.revoked = true;
                saveCollab(state);
                return ok({ token, revoked: true });
            },
        },
    };
}
