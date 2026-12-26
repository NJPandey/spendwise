export interface EventTemplate {
    type: 'wedding' | 'birthday' | 'ceremonial' | 'kitty_party' | 'anniversary' | 'housewarming' | 'baby_shower' | 'custom';
    label: string;
    color: string;
    defaultBudget: number;
    defaultGuests: number;
    description: string;
    budgetItems: Array<{ category: string; title: string; sharePct: number }>;
    tasks: Array<{ title: string; priority: 'high' | 'normal' | 'low' }>;
}

export const EVENT_TEMPLATES: EventTemplate[] = [
    {
        type: 'wedding',
        label: 'Marriage / Wedding',
        color: '#E11D48',
        defaultBudget: 800000,
        defaultGuests: 200,
        description: 'Venue, catering, photography, outfits, invitations, stay & rituals.',
        budgetItems: [
            { category: 'Venue', title: 'Banquet / Resort Booking', sharePct: 26 },
            { category: 'Catering', title: 'Food, Drinks & Live Counters', sharePct: 28 },
            { category: 'Decor', title: 'Mandap, Florals & Lighting', sharePct: 12 },
            { category: 'Photography', title: 'Photo, Video & Drone Team', sharePct: 10 },
            { category: 'Apparel', title: 'Wedding Outfits & Jewelry', sharePct: 12 },
            { category: 'Entertainment', title: 'DJ, Band & Sangeet Setup', sharePct: 5 },
            { category: 'Hospitality', title: 'Guest Stay & Transport', sharePct: 4 },
            { category: 'Invitations', title: 'Cards & Return Gifts', sharePct: 3 },
        ],
        tasks: [
            { title: 'Finalize guest list & family counts', priority: 'high' },
            { title: 'Book venue & lock dates', priority: 'high' },
            { title: 'Confirm caterer tasting & menu', priority: 'high' },
            { title: 'Book photographer & cinematographer', priority: 'normal' },
            { title: 'Send digital & printed invitations', priority: 'normal' },
            { title: 'Arrange return gifts & welcome hampers', priority: 'low' },
        ],
    },
    {
        type: 'birthday',
        label: 'Birthday Party',
        color: '#F59E0B',
        defaultBudget: 25000,
        defaultGuests: 25,
        description: 'Cake, venue, food, balloons/decor, games & return gifts.',
        budgetItems: [
            { category: 'Venue', title: 'Cafe / Rooftop Booking', sharePct: 25 },
            { category: 'Food', title: 'Snacks, Dinner & Beverages', sharePct: 35 },
            { category: 'Cake', title: 'Custom Birthday Cake', sharePct: 12 },
            { category: 'Decor', title: 'Balloons, Backdrop & Props', sharePct: 13 },
            { category: 'Gifts', title: 'Return Gifts & Goodie Bags', sharePct: 10 },
            { category: 'Photography', title: 'Instant Prints / Reel Shoot', sharePct: 5 },
        ],
        tasks: [
            { title: 'Pick theme & confirm venue', priority: 'high' },
            { title: 'Order custom cake', priority: 'high' },
            { title: 'Send invites & collect RSVPs', priority: 'normal' },
            { title: 'Buy party decor & props', priority: 'low' },
        ],
    },
    {
        type: 'ceremonial',
        label: 'Ceremonial / Festival',
        color: '#8B5CF6',
        defaultBudget: 50000,
        defaultGuests: 60,
        description: 'Puja & rituals, prasad/catering, tent & lighting, gifts & flowers.',
        budgetItems: [
            { category: 'Rituals', title: 'Pandit / Ceremony Essentials', sharePct: 15 },
            { category: 'Catering', title: 'Prasad & Community Feast', sharePct: 35 },
            { category: 'Decor', title: 'Flowers, Rangoli & Tent Lighting', sharePct: 20 },
            { category: 'Gifts', title: 'Shagun, Sweets & Gift Boxes', sharePct: 20 },
            { category: 'Apparel', title: 'Traditional Family Outfits', sharePct: 10 },
        ],
        tasks: [
            { title: 'Confirm auspicious date & priest', priority: 'high' },
            { title: 'Prepare puja & ritual shopping list', priority: 'high' },
            { title: 'Order sweets & catering', priority: 'normal' },
            { title: 'Coordinate seating & lighting setup', priority: 'low' },
        ],
    },
    {
        type: 'kitty_party',
        label: 'Kitty Party',
        color: '#EC4899',
        defaultBudget: 12000,
        defaultGuests: 12,
        description: 'Cafe/club booking, snacks, tambola & games, theme prizes.',
        budgetItems: [
            { category: 'Food', title: 'High-Tea, Starters & Lunch', sharePct: 55 },
            { category: 'Games', title: 'Tambola, Props & Winner Prizes', sharePct: 20 },
            { category: 'Decor', title: 'Theme Table Setup & Favors', sharePct: 15 },
            { category: 'Gifts', title: 'Lucky Draw & Return Favors', sharePct: 10 },
        ],
        tasks: [
            { title: 'Pick monthly theme & dress code', priority: 'normal' },
            { title: 'Reserve table / private dining area', priority: 'high' },
            { title: 'Plan 3 fun games & prize envelopes', priority: 'normal' },
        ],
    },
    {
        type: 'anniversary',
        label: 'Anniversary / Engagement',
        color: '#0D9488',
        defaultBudget: 75000,
        defaultGuests: 50,
        description: 'Intimate celebration, dinner, florals, cake & keepsakes.',
        budgetItems: [
            { category: 'Venue', title: 'Venue / Private Lounge', sharePct: 30 },
            { category: 'Catering', title: 'Dinner & Mocktails', sharePct: 35 },
            { category: 'Decor', title: 'Florals, Candles & Fairy Lights', sharePct: 15 },
            { category: 'Cake', title: 'Celebration Cake', sharePct: 8 },
            { category: 'Photography', title: 'Candid Photography', sharePct: 12 },
        ],
        tasks: [
            { title: 'Book lounge or private terrace', priority: 'high' },
            { title: 'Finalize menu & cake design', priority: 'normal' },
            { title: 'Create photo slideshow / playlist', priority: 'low' },
        ],
    },
    {
        type: 'housewarming',
        label: 'Housewarming',
        color: '#2563EB',
        defaultBudget: 40000,
        defaultGuests: 40,
        description: 'Griha pravesh, florals, lunch/dinner, decor & return favors.',
        budgetItems: [
            { category: 'Rituals', title: 'Puja Setup & Essentials', sharePct: 18 },
            { category: 'Catering', title: 'Lunch / Dinner Buffet', sharePct: 45 },
            { category: 'Decor', title: 'Torans, Marigolds & Lights', sharePct: 17 },
            { category: 'Gifts', title: 'Return Favors / Sweets', sharePct: 20 },
        ],
        tasks: [
            { title: 'Finish deep cleaning & lighting check', priority: 'high' },
            { title: 'Order catering & sweet boxes', priority: 'high' },
            { title: 'Send address pin & RSVP invite', priority: 'normal' },
        ],
    },
    {
        type: 'custom',
        label: 'Custom Occasion',
        color: '#6366F1',
        defaultBudget: 20000,
        defaultGuests: 20,
        description: 'Reunion, farewell, graduation, baby shower, or any occasion.',
        budgetItems: [
            { category: 'Venue', title: 'Location / Booking', sharePct: 30 },
            { category: 'Food', title: 'Catering & Drinks', sharePct: 40 },
            { category: 'Misc', title: 'Decor, Supplies & Gifts', sharePct: 30 },
        ],
        tasks: [
            { title: 'Set final date & headcount', priority: 'high' },
            { title: 'Assign organizer responsibilities', priority: 'normal' },
        ],
    },
];

export const EVENT_TEMPLATE_MAP = new Map(EVENT_TEMPLATES.map((t) => [t.type, t]));
