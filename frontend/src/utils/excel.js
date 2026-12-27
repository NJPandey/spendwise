import { getTodayKey } from './format';
import { normalizeCategoryId } from './constants';

const IMPORT_PRESET_KEY = 'spendwise_excel_import_preset_v1';
export const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const DEFAULT_CATEGORY_KEYWORDS = [
    { category: 'dining', keywords: ['swiggy', 'zomato', 'restaurant', 'cafe', 'coffee', 'starbucks', 'bistro', 'pizza', 'burger', 'kfc', 'mcdonald', 'dominos', 'dining', 'brunch', 'lunch', 'dinner', 'breakfast', 'bakery', 'bar', 'pub', 'uber eats'] },
    { category: 'groceries', keywords: ['grocery', 'groceries', 'bigbasket', 'blinkit', 'zepto', 'instamart', 'dmart', 'supermarket', 'mart', 'vegetable', 'fruits', 'milk', 'pantry', 'walmart', 'costco', 'whole foods', 'aldi', 'fresh'] },
    { category: 'housing', keywords: ['rent', 'mortgage', 'lease', 'maintenance', 'society', 'landlord', 'apartment', 'flat', 'brokerage', 'repair', 'plumber', 'electrician'] },
    { category: 'utilities', keywords: ['electric', 'electricity', 'water', 'gas', 'wifi', 'broadband', 'fiber', 'internet', 'airtel', 'jio', 'vodafone', 'vi ', 'bsnl', 'mobile', 'recharge', 'bill', 'utility', 'utilities', 'phone'] },
    { category: 'transport', keywords: ['uber', 'ola', 'rapido', 'lyft', 'taxi', 'cab', 'auto', 'metro', 'bus', 'train', 'irctc', 'fuel', 'petrol', 'diesel', 'shell', 'hpcl', 'bpcl', 'iocl', 'parking', 'toll', 'fastag', 'commute'] },
    { category: 'healthcare', keywords: ['hospital', 'clinic', 'doctor', 'pharmacy', 'apollo', 'medplus', '1mg', 'medicine', 'dental', 'dentist', 'lab', 'diagnostic', 'health', 'checkup', 'medical'] },
    { category: 'insurance', keywords: ['insurance', 'lic', 'policy', 'premium', 'star health', 'hdfc ergo', 'icici lombard', 'term plan'] },
    { category: 'subscriptions', keywords: ['netflix', 'spotify', 'prime', 'hotstar', 'disney', 'youtube', 'apple', 'icloud', 'google one', 'chatgpt', 'openai', 'adobe', 'notion', 'github', 'subscription', 'membership', 'cloud', 'saas'] },
    { category: 'shopping', keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'zara', 'h&m', 'nike', 'adidas', 'ikea', 'decathlon', 'croma', 'mall', 'shopping', 'clothes', 'shoes', 'electronics', 'laptop', 'phone purchase'] },
    { category: 'entertainment', keywords: ['movie', 'cinema', 'pvr', 'inox', 'bookmyshow', 'concert', 'event', 'game', 'steam', 'playstation', 'xbox', 'netflix', 'bowling', 'amusement', 'club'] },
    { category: 'travel', keywords: ['flight', 'indigo', 'air india', 'vistara', 'spicejet', 'makemytrip', 'goibibo', 'airbnb', 'hotel', 'booking.com', 'oyo', 'resort', 'trip', 'vacation', 'holiday', 'visa', 'luggage'] },
    { category: 'personal_care', keywords: ['salon', 'haircut', 'spa', 'gym', 'fitness', 'cult.fit', 'wellness', 'nykaa', 'cosmetic', 'skincare', 'grooming', 'yoga'] },
    { category: 'education', keywords: ['udemy', 'coursera', 'course', 'tuition', 'school', 'college', 'fees', 'book', 'kindle', 'exam', 'certification', 'workshop'] },
    { category: 'investments', keywords: ['sip', 'mutual fund', 'zerodha', 'groww', 'upstox', 'kuvera', 'etf', 'nifty', 'stock', 'equity', 'nps', 'ppf', 'elss', 'invest'] },
    { category: 'savings', keywords: ['savings', 'emergency fund', 'fixed deposit', 'fd ', 'rd ', 'recurring deposit', 'reserve', 'vault'] },
    { category: 'debt_emi', keywords: ['emi', 'loan', 'credit card bill', 'repayment', 'installment', 'mortgage payment', 'bajaj finserv'] },
    { category: 'gifts', keywords: ['gift', 'donation', 'charity', 'wedding', 'birthday', 'present', 'flowers', 'ferns n petals'] },
    { category: 'taxes', keywords: ['tax', 'gst', 'tds', 'income tax', 'itr', 'challan', 'fee', 'penalty'] },
];

export const PAYMENT_KEYWORDS = [
    { mode: 'upi', keywords: ['upi', 'gpay', 'google pay', 'phonepe', 'paytm', 'bhim', 'neft/upi', 'imps/upi'] },
    { mode: 'card', keywords: ['card', 'credit', 'debit', 'visa', 'mastercard', 'rupay', 'amex', 'pos ', 'swipe'] },
    { mode: 'netbanking', keywords: ['netbanking', 'neft', 'rtgs', 'imps', 'bank transfer', 'ach', 'ecs', 'auto-debit', 'mandate'] },
    { mode: 'cash', keywords: ['cash', 'atm', 'withdrawal'] },
    { mode: 'wallet', keywords: ['wallet', 'amazon pay', 'mobikwik', 'freecharge', 'fastag'] },
];

const HEADER_PATTERNS = {
    date: ['date', 'txn date', 'transaction date', 'value date', 'posted', 'posting date', 'timestamp', 'day'],
    title: ['title', 'description', 'narration', 'particulars', 'merchant', 'details', 'item', 'name', 'memo', 'payee', 'transaction'],
    amount: ['amount', 'amt', 'total', 'value', 'cost', 'price', 'spent', 'inr', 'usd', 'eur', 'gbp'],
    debit: ['debit', 'withdrawal', 'withdrawals', 'dr', 'outflow', 'debit amt', 'withdrawal amt', 'debit amount', 'expense'],
    credit: ['credit', 'deposit', 'deposits', 'cr', 'inflow', 'credit amt', 'deposit amt', 'credit amount', 'income'],
    category: ['category', 'cat', 'group', 'expense type', 'tag', 'classification'],
    paymentMode: ['payment mode', 'payment', 'mode', 'wallet', 'account', 'method', 'paid via', 'channel', 'instrument'],
    notes: ['notes', 'note', 'remarks', 'remark', 'comment', 'comments', 'ref', 'reference', 'ref no'],
};

export function loadImportPreset() {
    try {
        const raw = localStorage.getItem(IMPORT_PRESET_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        // ignore
    }
    return {
        dateFormat: 'auto',
        amountMode: 'auto', // 'auto' | 'single' | 'split'
        ignoreCredits: true,
        invertSigns: false,
        skipDuplicates: true,
        importGrain: 'raw', // 'raw' | 'day' | 'week' | 'month' | 'year'
        defaultCategory: 'others',
        defaultPaymentMode: 'upi',
        customRules: [], // [{ keyword: '...', category: '...' }]
    };
}

export function saveImportPreset(preset) {
    try {
        localStorage.setItem(IMPORT_PRESET_KEY, JSON.stringify(preset));
    } catch {
        // ignore
    }
}

/**
 * RFC-4180 quote-safe CSV/TSV parser returning 2D string rows.
 */
export function parseDelimitedText(text, delimiter = ',') {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const next = text[i + 1];
        if (inQuotes) {
            if (ch === '"' && next === '"') {
                cell += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                cell += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === delimiter) {
            row.push(cell);
            cell = '';
        } else if (ch === '\r' && next === '\n') {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
            i++;
        } else if (ch === '\n' || ch === '\r') {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        } else {
            cell += ch;
        }
    }
    if (cell.length > 0 || row.length > 0) {
        row.push(cell);
        rows.push(row);
    }
    return rows;
}

/**
 * Reads any `.xlsx`, `.csv`, or `.tsv` File into normalized sheets:
 * [{ sheet: string, data: Array<Array<any>> }]
 */
export async function readSpreadsheetFile(file) {
    if (file.size > MAX_IMPORT_FILE_BYTES) {
        throw new Error('File is too large. Maximum supported size is 10 MB.');
    }
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) {
        const text = await file.text();
        const delimiter = name.endsWith('.tsv') ? '\t' : text.split('\n')[0]?.includes('\t') && !text.split('\n')[0]?.includes(',') ? '\t' : ',';
        const data = parseDelimitedText(text, delimiter);
        return [{ sheet: file.name, data }];
    }
    if (name.endsWith('.xlsx')) {
        const { default: readXlsxFile } = await import('read-excel-file/browser');
        const sheets = await readXlsxFile(file);
        return sheets.map((s) => ({ sheet: s.sheet || 'Sheet1', data: s.data || [] }));
    }
    throw new Error('Unsupported file format. Please upload an .xlsx, .csv, or .tsv file.');
}

function matchHeaderField(headerText) {
    const clean = String(headerText ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (!clean) return null;
    for (const [field, patterns] of Object.entries(HEADER_PATTERNS)) {
        if (patterns.some((p) => clean === p)) return field;
    }
    for (const [field, patterns] of Object.entries(HEADER_PATTERNS)) {
        if (patterns.some((p) => clean.includes(p))) return field;
    }
    return null;
}

/**
 * Finds the most likely header row index (0-based) within the top 15 rows
 * and suggests column mappings.
 */
export function detectHeaderAndMapping(rows) {
    let bestRowIdx = 0;
    let bestScore = -1;
    let bestMapping = {
        date: -1,
        title: -1,
        amount: -1,
        debit: -1,
        credit: -1,
        category: -1,
        paymentMode: -1,
        notes: -1,
    };

    const limit = Math.min(15, rows.length);
    for (let r = 0; r < limit; r++) {
        const row = rows[r] || [];
        const nonEmpty = row.filter((c) => c !== null && c !== undefined && String(c).trim() !== '').length;
        if (nonEmpty < 2) continue;

        const mapping = {
            date: -1, title: -1, amount: -1, debit: -1, credit: -1,
            category: -1, paymentMode: -1, notes: -1,
        };
        let score = 0;
        row.forEach((cell, colIdx) => {
            const field = matchHeaderField(cell);
            if (field && mapping[field] === -1) {
                mapping[field] = colIdx;
                score += field === 'date' || field === 'title' || field === 'amount' || field === 'debit' ? 3 : 1;
            }
        });
        if (score > bestScore) {
            bestScore = score;
            bestRowIdx = r;
            bestMapping = mapping;
        }
    }

    return { headerRowIndex: bestRowIdx, mapping: bestMapping };
}

function pad2(n) {
    return String(n).padStart(2, '0');
}

function toDateKeyIfValid(y, m, d) {
    const yy = y < 100 ? (y >= 70 ? 1900 + y : 2000 + y) : y;
    if (yy < 1970 || yy > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(yy, m - 1, d));
    if (dt.getUTCFullYear() !== yy || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return `${yy}-${pad2(m)}-${pad2(d)}`;
}

const MONTH_MAP = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
    may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
    sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

export function parseSmartDate(raw, formatHint = 'auto') {
    if (raw === null || raw === undefined || raw === '') return null;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        return toDateKeyIfValid(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
    }
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
        // Excel 1900 serial date
        const epoch = new Date(Date.UTC(1899, 11, 30));
        epoch.setUTCDate(epoch.getUTCDate() + Math.floor(raw));
        return toDateKeyIfValid(epoch.getUTCFullYear(), epoch.getUTCMonth() + 1, epoch.getUTCDate());
    }
    const str = String(raw).trim();
    if (!str) return null;

    // ISO YYYY-MM-DD or YYYY/MM/DD (with optional time)
    const isoMatch = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (isoMatch) {
        return toDateKeyIfValid(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    }

    // DD MMM YYYY / DD-MMM-YY
    const alphaMatch = str.match(/^(\d{1,2})[\s-/]([A-Za-z]{3,9})[\s-/,]+(\d{2,4})/);
    if (alphaMatch) {
        const m = MONTH_MAP[alphaMatch[2].toLowerCase()];
        if (m) return toDateKeyIfValid(Number(alphaMatch[3]), m, Number(alphaMatch[1]));
    }

    // MMM DD, YYYY
    const mdyAlpha = str.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{2,4})/);
    if (mdyAlpha) {
        const m = MONTH_MAP[mdyAlpha[1].toLowerCase()];
        if (m) return toDateKeyIfValid(Number(mdyAlpha[3]), m, Number(mdyAlpha[2]));
    }

    // Numeric D/M/Y or M/D/Y
    const numMatch = str.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (numMatch) {
        const a = Number(numMatch[1]);
        const b = Number(numMatch[2]);
        const y = Number(numMatch[3]);
        if (formatHint === 'MDY') return toDateKeyIfValid(y, a, b);
        if (formatHint === 'DMY') return toDateKeyIfValid(y, b, a);
        // Auto heuristic: if first > 12 it must be DMY; if second > 12 it must be MDY; default DMY (India/global)
        if (a > 12) return toDateKeyIfValid(y, b, a);
        if (b > 12) return toDateKeyIfValid(y, a, b);
        return toDateKeyIfValid(y, b, a);
    }

    const fallback = new Date(str);
    if (!Number.isNaN(fallback.getTime())) {
        return toDateKeyIfValid(fallback.getFullYear(), fallback.getMonth() + 1, fallback.getDate());
    }
    return null;
}

export function parseSmartAmountDetails(raw) {
    if (raw === null || raw === undefined || raw === '') return { value: NaN, isCredit: false };
    if (typeof raw === 'number') return { value: Number.isFinite(raw) ? raw : NaN, isCredit: false };
    let str = String(raw).trim();
    if (!str) return { value: NaN, isCredit: false };

    let negative = false;
    let isCredit = false;
    if (str.startsWith('(') && str.endsWith(')')) {
        negative = true;
        str = str.slice(1, -1);
    }
    if (/\bdr\b/i.test(str)) {
        str = str.replace(/\bdr\b/gi, '');
    }
    if (/\bcr\b/i.test(str)) {
        negative = false;
        isCredit = true;
        str = str.replace(/\bcr\b/gi, '');
    }
    str = str.replace(/[₹$€£,\s]|INR|USD|EUR|GBP/gi, '');
    const num = Number(str);
    if (!Number.isFinite(num)) return { value: NaN, isCredit: false };
    return { value: negative ? -Math.abs(num) : num, isCredit };
}

export function parseSmartAmount(raw) {
    return parseSmartAmountDetails(raw).value;
}

export function detectPaymentMode(rawMode, title = '', fallback = 'upi') {
    const hay = `${rawMode ?? ''} ${title ?? ''}`.toLowerCase();
    for (const rule of PAYMENT_KEYWORDS) {
        if (rule.keywords.some((kw) => hay.includes(kw))) return rule.mode;
    }
    const clean = String(rawMode ?? '').trim().toLowerCase();
    if (['upi', 'card', 'netbanking', 'cash', 'wallet'].includes(clean)) return clean;
    return fallback;
}

export function autoCategorize(title, rawCategory, customRules = [], categories = [], fallback = 'others') {
    const catIds = new Set(categories.map((c) => c.id));
    if (rawCategory) {
        const cleanRaw = String(rawCategory).trim().toLowerCase();
        const exact = categories.find(
            (c) => c.id.toLowerCase() === cleanRaw || c.label.toLowerCase() === cleanRaw,
        );
        if (exact) return exact.id;
        const normalized = normalizeCategoryId(cleanRaw);
        if (normalized !== 'others' && (catIds.size === 0 || catIds.has(normalized))) return normalized;
        const partial = categories.find((c) => c.label.toLowerCase().includes(cleanRaw) || cleanRaw.includes(c.id.replace('_', ' ')));
        if (partial) return partial.id;
    }

    const hay = `${title ?? ''} ${rawCategory ?? ''}`.toLowerCase();
    for (const rule of customRules) {
        const kw = String(rule.keyword ?? '').trim().toLowerCase();
        if (kw && hay.includes(kw)) return rule.category;
    }
    for (const group of DEFAULT_CATEGORY_KEYWORDS) {
        if (group.keywords.some((kw) => hay.includes(kw))) {
            if (catIds.size === 0 || catIds.has(group.category)) return group.category;
        }
    }
    return fallback;
}

export function getIsoWeekKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const dayNum = dt.getUTCDay() || 7;
    dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
    return `${dt.getUTCFullYear()}-W${pad2(weekNo)}`;
}

/**
 * Converts raw sheet rows into normalized SpendWise expenses according to mapping & custom settings.
 */
export function transformRowsForImport({
    rows,
    headerRowIndex,
    mapping,
    options,
    categories = [],
    existingExpenses = [],
}) {
    const existingKeys = new Set(
        existingExpenses.map((e) => `${e.date}|${String(e.title).trim().toLowerCase()}|${Number(e.amount).toFixed(2)}`),
    );

    const parsed = [];
    const footerSkip = Math.max(0, Number(options.skipFooterRows) || 0);
    const endIdx = Math.max(headerRowIndex + 1, rows.length - footerSkip);

    const useSplit = options.amountMode === 'split' || (options.amountMode === 'auto' && mapping.debit >= 0);

    for (let r = headerRowIndex + 1; r < endIdx; r++) {
        const row = rows[r] || [];
        if (!row.some((c) => c !== null && c !== undefined && String(c).trim() !== '')) continue;

        const rawDate = mapping.date >= 0 ? row[mapping.date] : null;
        const date = parseSmartDate(rawDate, options.dateFormat || 'auto');
        const rawTitle = mapping.title >= 0 ? String(row[mapping.title] ?? '').trim() : '';
        const rawCat = mapping.category >= 0 ? String(row[mapping.category] ?? '').trim() : '';
        const rawMode = mapping.paymentMode >= 0 ? String(row[mapping.paymentMode] ?? '').trim() : '';
        const rawNotes = mapping.notes >= 0 ? String(row[mapping.notes] ?? '').trim() : '';

        let amount = NaN;
        let isCredit = false;
        if (useSplit && (mapping.debit >= 0 || mapping.credit >= 0)) {
            const debit = mapping.debit >= 0 ? parseSmartAmount(row[mapping.debit]) : NaN;
            const credit = mapping.credit >= 0 ? parseSmartAmount(row[mapping.credit]) : NaN;
            if (Number.isFinite(debit) && Math.abs(debit) > 0) {
                amount = Math.abs(debit);
            } else if (Number.isFinite(credit) && Math.abs(credit) > 0) {
                isCredit = true;
                amount = Math.abs(credit);
            }
        } else if (mapping.amount >= 0) {
            const { value: val, isCredit: markedCredit } = parseSmartAmountDetails(row[mapping.amount]);
            if (Number.isFinite(val)) {
                if (markedCredit) {
                    isCredit = true;
                    amount = Math.abs(val);
                } else {
                    const signed = options.invertSigns ? -val : val;
                    if (signed < 0) {
                        amount = Math.abs(signed);
                    } else if (signed > 0) {
                        // For single-column positive expenses (most CSV/Excel trackers), treat positive as expense
                        amount = signed;
                    }
                }
            }
        }

        if (!date) {
            parsed.push({ rowNumber: r + 1, status: 'error', reason: 'Invalid or missing date', title: rawTitle || '(blank)', rawDate: String(rawDate ?? '') });
            continue;
        }
        if (isCredit && options.ignoreCredits) {
            parsed.push({ rowNumber: r + 1, status: 'skipped', reason: 'Credit / inflow skipped', date, title: rawTitle || 'Credit', amount });
            continue;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            parsed.push({ rowNumber: r + 1, status: 'error', reason: 'Missing or zero amount', date, title: rawTitle || '(blank)' });
            continue;
        }
        if (options.filterFrom && date < options.filterFrom) {
            parsed.push({ rowNumber: r + 1, status: 'skipped', reason: 'Before start date', date, title: rawTitle, amount });
            continue;
        }
        if (options.filterTo && date > options.filterTo) {
            parsed.push({ rowNumber: r + 1, status: 'skipped', reason: 'After end date', date, title: rawTitle, amount });
            continue;
        }

        const title = (rawTitle || rawCat || 'Imported Expense').slice(0, 120);
        const category = autoCategorize(title, rawCat, options.customRules, categories, options.defaultCategory || 'others');
        const paymentMode = detectPaymentMode(rawMode, title, options.defaultPaymentMode || 'upi');
        const dupKey = `${date}|${title.toLowerCase()}|${amount.toFixed(2)}`;
        const isDuplicate = options.skipDuplicates && existingKeys.has(dupKey);

        parsed.push({
            rowNumber: r + 1,
            status: isDuplicate ? 'duplicate' : 'ready',
            reason: isDuplicate ? 'Already exists' : '',
            date,
            title,
            amount: Math.round(amount * 100) / 100,
            category,
            paymentMode,
            isFixed: Boolean(options.markFixed),
            notes: rawNotes.slice(0, 500),
        });
    }

    const grain = options.importGrain || 'raw';
    if (grain === 'raw') return parsed;

    // Optional rollup by Day / Week / Month / Year + Category
    const buckets = new Map();
    const nonReady = [];
    for (const row of parsed) {
        if (row.status !== 'ready') {
            nonReady.push(row);
            continue;
        }
        let periodKey = row.date;
        let targetDate = row.date;
        if (grain === 'week') {
            periodKey = getIsoWeekKey(row.date);
            targetDate = row.date;
        } else if (grain === 'month') {
            periodKey = row.date.slice(0, 7);
            targetDate = `${periodKey}-01`;
        } else if (grain === 'year') {
            periodKey = row.date.slice(0, 4);
            targetDate = `${periodKey}-01-01`;
        }
        const bKey = `${periodKey}|${row.category}`;
        const existing = buckets.get(bKey);
        if (!existing) {
            const catLabel = categories.find((c) => c.id === row.category)?.label || row.category;
            buckets.set(bKey, {
                rowNumber: row.rowNumber,
                status: 'ready',
                reason: `${grain} summary (1 item)`,
                date: targetDate,
                title: `${catLabel} (${periodKey})`.slice(0, 120),
                amount: row.amount,
                category: row.category,
                paymentMode: row.paymentMode,
                isFixed: Boolean(options.markFixed),
                notes: row.title,
                _count: 1,
            });
        } else {
            existing.amount = Math.round((existing.amount + row.amount) * 100) / 100;
            existing._count += 1;
            existing.reason = `${grain} summary (${existing._count} items)`;
            if (existing.notes.length < 440) existing.notes = `${existing.notes}, ${row.title}`.slice(0, 500);
        }
    }
    return [...buckets.values(), ...nonReady];
}

const safeText = (v) => {
    const s = String(v ?? '');
    return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

/**
 * Generates and downloads a formatted multi-sheet Excel (.xlsx) workbook
 * containing filtered transactions plus Category, Day, Week, Month & Year summaries.
 */
export async function exportExpensesToXlsx({ expenses = [], filename = null, includeSummaries = true }) {
    const totalAmount = Math.round(expenses.reduce((s, r) => s + Number(r.amount || 0), 0) * 100) / 100;
    const headerStyle = { fontWeight: 'bold', backgroundColor: '#0F172A', color: '#FFFFFF', align: 'left' };

    const expenseRows = [
        [
            { value: 'Date', ...headerStyle },
            { value: 'Title', ...headerStyle },
            { value: 'Category', ...headerStyle },
            { value: 'Group', ...headerStyle },
            { value: 'Amount', ...headerStyle, align: 'right' },
            { value: 'Payment Mode', ...headerStyle },
            { value: 'Type', ...headerStyle },
            { value: 'Week', ...headerStyle },
            { value: 'Month', ...headerStyle },
            { value: 'Year', ...headerStyle },
            { value: 'Notes', ...headerStyle },
        ],
        ...expenses.map((r) => [
            { type: String, value: r.date },
            { type: String, value: safeText(r.title) },
            { type: String, value: safeText(r.categoryLabel || r.category) },
            { type: String, value: safeText(r.categoryGroup || '') },
            { type: Number, value: Math.round(Number(r.amount) * 100) / 100, format: '#,##0.00' },
            { type: String, value: String(r.paymentMode || '').toUpperCase() },
            { type: String, value: r.isFixed ? 'Fixed' : 'Variable' },
            { type: String, value: getIsoWeekKey(r.date) },
            { type: String, value: r.date.slice(0, 7) },
            { type: String, value: r.date.slice(0, 4) },
            { type: String, value: safeText(r.notes || '') },
        ]),
        [
            { value: 'TOTAL', fontWeight: 'bold', backgroundColor: '#E2E8F0' },
            { value: `${expenses.length} transactions`, fontWeight: 'bold', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { type: Number, value: totalAmount, fontWeight: 'bold', backgroundColor: '#E2E8F0', format: '#,##0.00' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
            { value: '', backgroundColor: '#E2E8F0' },
        ],
    ];

    const sheets = [
        {
            sheet: 'Expenses',
            data: expenseRows,
            columns: [
                { width: 12 }, { width: 28 }, { width: 18 }, { width: 13 }, { width: 14 },
                { width: 14 }, { width: 10 }, { width: 11 }, { width: 10 }, { width: 8 }, { width: 28 },
            ],
            stickyRowsCount: 1,
        },
    ];

    if (includeSummaries) {
        const rollup = (keyFn) => {
            const map = new Map();
            for (const r of expenses) {
                const k = keyFn(r);
                const cur = map.get(k) || { count: 0, total: 0, extra: r.categoryGroup || '' };
                cur.count += 1;
                cur.total = Math.round((cur.total + Number(r.amount || 0)) * 100) / 100;
                map.set(k, cur);
            }
            return [...map.entries()];
        };

        const catEntries = rollup((r) => r.categoryLabel || r.category).sort((a, b) => b[1].total - a[1].total);
        sheets.push({
            sheet: 'By Category',
            data: [
                [
                    { value: 'Category', ...headerStyle },
                    { value: 'Group', ...headerStyle },
                    { value: 'Transactions', ...headerStyle, align: 'right' },
                    { value: 'Total', ...headerStyle, align: 'right' },
                    { value: 'Share %', ...headerStyle, align: 'right' },
                ],
                ...catEntries.map(([name, info]) => [
                    { type: String, value: safeText(name) },
                    { type: String, value: safeText(info.extra) },
                    { type: Number, value: info.count },
                    { type: Number, value: info.total, format: '#,##0.00' },
                    { type: Number, value: totalAmount > 0 ? Math.round((info.total / totalAmount) * 1000) / 10 : 0, format: '0.0' },
                ]),
            ],
            columns: [{ width: 22 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 10 }],
            stickyRowsCount: 1,
        });

        const makePeriodSheet = (sheetName, colLabel, keyFn) => {
            const entries = rollup(keyFn).sort((a, b) => a[0].localeCompare(b[0]));
            sheets.push({
                sheet: sheetName,
                data: [
                    [
                        { value: colLabel, ...headerStyle },
                        { value: 'Transactions', ...headerStyle, align: 'right' },
                        { value: 'Total', ...headerStyle, align: 'right' },
                    ],
                    ...entries.map(([k, info]) => [
                        { type: String, value: k },
                        { type: Number, value: info.count },
                        { type: Number, value: info.total, format: '#,##0.00' },
                    ]),
                ],
                columns: [{ width: 16 }, { width: 14 }, { width: 16 }],
                stickyRowsCount: 1,
            });
        };

        makePeriodSheet('By Day', 'Date', (r) => r.date);
        makePeriodSheet('By Week', 'Week', (r) => getIsoWeekKey(r.date));
        makePeriodSheet('By Month', 'Month', (r) => r.date.slice(0, 7));
        makePeriodSheet('By Year', 'Year', (r) => r.date.slice(0, 4));
    }

    const outName = filename || `spendwise_expenses_${getTodayKey()}.xlsx`;
    const { default: writeXlsxFile } = await import('write-excel-file/browser');
    await writeXlsxFile(sheets).toFile(outName);
    return { filename: outName, count: expenses.length, totalAmount };
}

/**
 * Exports any array of flat objects (e.g., Splitwise expenses, Event budgets, Monthly report) to .xlsx.
 */
export async function exportRowsToExcel({ rows = [], filename = 'report.xlsx', sheetName = 'Report' }) {
    if (!rows.length) return { filename, count: 0 };
    const headers = Object.keys(rows[0]);
    const headerStyle = { fontWeight: 'bold', backgroundColor: '#0F172A', color: '#FFFFFF', align: 'left' };
    const data = [
        headers.map((h) => ({ value: safeText(h), ...headerStyle })),
        ...rows.map((r) =>
            headers.map((h) => {
                const v = r[h];
                if (typeof v === 'number' && Number.isFinite(v)) {
                    return { type: Number, value: Math.round(v * 100) / 100, format: '#,##0.00' };
                }
                return { type: String, value: safeText(v ?? '') };
            }),
        ),
    ];
    const { default: writeXlsxFile } = await import('write-excel-file/browser');
    await writeXlsxFile([
        {
            sheet: sheetName.slice(0, 31),
            data,
            columns: headers.map(() => ({ width: 18 })),
            stickyRowsCount: 1,
        },
    ]).toFile(filename);
    return { filename, count: rows.length };
}
