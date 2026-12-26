import { describe, it, expect } from 'vitest';
import {
    autoCategorize,
    detectHeaderAndMapping,
    parseDelimitedText,
    parseSmartAmount,
    parseSmartDate,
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
});
