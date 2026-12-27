import { describe, it, expect } from 'vitest';
import {
    autoCategorize,
    detectHeaderAndMapping,
    parseDelimitedText,
    parseSmartAmount,
    parseSmartAmountDetails,
    parseSmartDate,
    readSpreadsheetFile,
    MAX_IMPORT_FILE_BYTES,
    transformRowsForImport,
} from '../src/utils/excel';
import { DEFAULT_CATEGORIES } from '../src/utils/constants';

describe('Excel Intelligent Import Engine', () => {
    it('parses dates across ISO, DMY, MDY, text months, and Excel serial numbers', () => {
        expect(parseSmartDate('2026-12-25')).toBe('2026-12-25');
        expect(parseSmartDate('25/12/2026', 'DMY')).toBe('2026-12-25');
        expect(parseSmartDate('12/25/2026', 'MDY')).toBe('2026-12-25');
        expect(parseSmartDate('05-Jan-2026')).toBe('2026-01-05');
        expect(parseSmartDate(46023)).toBe('2026-01-01');
    });

    it('cleans currency symbols, commas, accounting parentheses, and DR/CR tags', () => {
        expect(parseSmartAmount('₹ 1,250.50')).toBe(1250.5);
        expect(parseSmartAmount('$49.99')).toBe(49.99);
        expect(parseSmartAmount('(300.00)')).toBe(-300);
        expect(parseSmartAmount('500 DR')).toBe(500);
    });

    it('auto-detects bank statement header rows, split debit/credit, categories & duplicates', () => {
        const csv = [
            'Account Statement,,',
            'Txn Date,Narration,Withdrawal Amt,Deposit Amt,Payment Mode',
            '10/12/2026,"Swiggy, Bangalore",480,,UPI',
            '11/12/2026,Salary Credit,,85000,NEFT',
            '12/12/2026,Uber Airport Ride,920,,Card',
        ].join('\n');

        const rows = parseDelimitedText(csv);
        const { headerRowIndex, mapping } = detectHeaderAndMapping(rows);
        expect(headerRowIndex).toBe(1);
        expect(mapping.date).toBe(0);
        expect(mapping.title).toBe(1);
        expect(mapping.debit).toBe(2);
        expect(mapping.credit).toBe(3);

        const converted = transformRowsForImport({
            rows,
            headerRowIndex,
            mapping,
            options: {
                dateFormat: 'DMY',
                amountMode: 'auto',
                ignoreCredits: true,
                skipDuplicates: true,
                importGrain: 'raw',
                defaultCategory: 'others',
                defaultPaymentMode: 'upi',
                customRules: [{ keyword: 'airport', category: 'travel' }],
            },
            categories: DEFAULT_CATEGORIES,
            existingExpenses: [
                { date: '2026-12-10', title: 'Swiggy, Bangalore', amount: 480 },
            ],
        });

        expect(converted).toHaveLength(3);
        expect(converted[0].status).toBe('duplicate');
        expect(converted[1].status).toBe('skipped');
        expect(converted[2].status).toBe('ready');
        expect(converted[2].category).toBe('travel'); // custom rule matched!
        expect(converted[2].paymentMode).toBe('card');
    });

    it('supports built-in keyword categorization and monthly rollup conversion', () => {
        expect(autoCategorize('Netflix Monthly', '', [], DEFAULT_CATEGORIES)).toBe('subscriptions');
        expect(autoCategorize('BigBasket Order', '', [], DEFAULT_CATEGORIES)).toBe('groceries');

        const rows = [
            ['Date', 'Description', 'Amount'],
            ['2026-12-01', 'Zomato Lunch', '300'],
            ['2026-12-05', 'Swiggy Dinner', '500'],
        ];
        const rolled = transformRowsForImport({
            rows,
            headerRowIndex: 0,
            mapping: { date: 0, title: 1, amount: 2, debit: -1, credit: -1, category: -1, paymentMode: -1, notes: -1 },
            options: { importGrain: 'month', amountMode: 'single', dateFormat: 'auto', skipDuplicates: true, defaultCategory: 'others', defaultPaymentMode: 'upi', customRules: [] },
            categories: DEFAULT_CATEGORIES,
            existingExpenses: [],
        });

        expect(rolled).toHaveLength(1);
        expect(rolled[0].date).toBe('2026-12-01');
        expect(rolled[0].amount).toBe(800);
        expect(rolled[0].category).toBe('dining');
    });

    it('detects single-column Cr rows as credits and honors ignoreCredits', () => {
        expect(parseSmartAmountDetails('500.00 Cr')).toEqual({ value: 500, isCredit: true });
        expect(parseSmartAmountDetails('₹1,200 CR')).toEqual({ value: 1200, isCredit: true });
        expect(parseSmartAmountDetails('450 DR')).toEqual({ value: 450, isCredit: false });
        expect(parseSmartAmountDetails('(300.00)')).toEqual({ value: -300, isCredit: false });

        const rows = [
            ['Date', 'Description', 'Amount'],
            ['2026-12-10', 'Salary Refund', '500.00 Cr'],
            ['2026-12-11', 'Coffee Shop', '250.00 Dr'],
            ['2026-12-12', 'Book Store', '400.00'],
        ];
        const mapping = { date: 0, title: 1, amount: 2, debit: -1, credit: -1, category: -1, paymentMode: -1, notes: -1 };

        const ignored = transformRowsForImport({
            rows,
            headerRowIndex: 0,
            mapping,
            options: { importGrain: 'raw', amountMode: 'single', ignoreCredits: true, dateFormat: 'auto', skipDuplicates: false, defaultCategory: 'others', defaultPaymentMode: 'upi', customRules: [] },
            categories: DEFAULT_CATEGORIES,
            existingExpenses: [],
        });
        expect(ignored).toHaveLength(3);
        expect(ignored[0].status).toBe('skipped');
        expect(ignored[0].reason).toMatch(/credit/i);
        expect(ignored[1].status).toBe('ready');
        expect(ignored[1].amount).toBe(250);
        expect(ignored[2].status).toBe('ready');
        expect(ignored[2].amount).toBe(400);

        const included = transformRowsForImport({
            rows,
            headerRowIndex: 0,
            mapping,
            options: { importGrain: 'raw', amountMode: 'single', ignoreCredits: false, dateFormat: 'auto', skipDuplicates: false, defaultCategory: 'others', defaultPaymentMode: 'upi', customRules: [] },
            categories: DEFAULT_CATEGORIES,
            existingExpenses: [],
        });
        expect(included[0].status).toBe('ready');
        expect(included[0].amount).toBe(500);
    });

    it('rejects files exceeding the 10 MB size cap', async () => {
        const oversized = { name: 'big.csv', size: MAX_IMPORT_FILE_BYTES + 1, text: async () => '' };
        await expect(readSpreadsheetFile(oversized)).rejects.toThrow(/10 MB/i);
    });
});
