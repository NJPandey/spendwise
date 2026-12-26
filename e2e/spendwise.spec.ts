import { test, expect } from '@playwright/test';

test.describe('SpendWise E2E', () => {
    test.beforeEach(async ({ request }) => {
        await request.post('/api/v1/backup/reset');
    });

    test('core user journey: onboarding, quick-add persistence, demo data, theme, budgets, timeline, insights', async ({ page, request, isMobile }) => {
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        const failedRequests: string[] = [];

        page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('response', (res) => {
            if (res.status() >= 400 && !res.url().includes('favicon')) {
                failedRequests.push(`${res.status()} ${res.url()}`);
            }
        });

        // 1. Fresh onboarding
        await page.goto('/');
        await expect(page.getByText('STEP 01')).toBeVisible();
        await expect(page.getByRole('button', { name: /Try Sample Data/i })).toBeVisible();

        // Check zero horizontal overflow
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(overflow).toBeTruthy();

        // 2. Quick-Add Drawer & persistence across reload
        if (isMobile) {
            await page.getByRole('button', { name: 'Add expense' }).click();
        } else {
            await page.getByRole('button', { name: 'Add Expense' }).click();
        }
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        await dialog.getByRole('button', { name: '+500' }).click();
        await dialog.getByPlaceholder(/Morning coffee/i).fill('Playwright Groceries');
        await dialog.getByRole('button', { name: 'Save Expense' }).click();
        await expect(dialog).toBeHidden();
        await expect(page.getByText('Playwright Groceries')).toBeVisible();

        await page.reload();
        await expect(page.getByText('Playwright Groceries')).toBeVisible();

        // 3. Load realistic sample month via API & verify views
        await request.post('/api/v1/backup/seed-demo');
        await page.reload();
        await expect(page.getByText('Wallets')).toBeVisible();
        await expect(page.getByText('Spending Breakdown')).toBeVisible();

        // 4. Budgets page + Paid in full fixed rent + Bill toggle
        await page.goto('/planner');
        await expect(page.getByText('Paid in full').first()).toBeVisible();
        const budgetOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(budgetOverflow).toBeTruthy();

        // 5. Timeline search & view toggle
        await page.goto('/expenses');
        await expect(page.getByText('Morning Espresso')).toBeVisible();
        await page.getByPlaceholder(/Search expenses/i).fill('Espresso');
        await expect(page.getByText('1 transaction')).toBeVisible();
        const timelineOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(timelineOverflow).toBeTruthy();

        // 6. Insights + 50/30/20 + Simulator
        await page.goto('/insights');
        await expect(page.getByText('50 / 30 / 20 Balance')).toBeVisible();
        await expect(page.getByText('Smart Saving Advice')).toBeVisible();
        const insightsOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(insightsOverflow).toBeTruthy();

        // 7. Unknown route renders NotFound fallback
        await page.goto('/unknown-page-check');
        await expect(page.getByText('Page not found')).toBeVisible();

        // 8. Theme toggle persists across reload
        await page.goto('/settings?tab=appearance');
        const toggle = page.getByRole('switch');
        await toggle.click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

        expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
        expect(pageErrors, pageErrors.join('\n')).toEqual([]);
        expect(failedRequests, failedRequests.join('\n')).toEqual([]);
    });
});
