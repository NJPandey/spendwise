import { test, expect } from '@playwright/test';

test.describe('SpendWise E2E', () => {
    test.beforeEach(async ({ request }) => {
        await request.post('/api/v1/backup/reset');
    });

    test('core user journey: live default empty, test data toggle, future plan, excel modal, budgets, timeline, insights', async ({ page, isMobile }) => {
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

        // 1. Live workspace starts completely empty by default
        await page.goto('/');
        await expect(page.getByText('STEP 01')).toBeVisible();
        await expect(page.getByRole('button', { name: /Try Test Data/i })).toBeVisible();

        // Check zero horizontal overflow on Live mobile & desktop
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(overflow).toBeTruthy();

        // 2. Quick-Add in Live mode & persistence across reload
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

        // 3. Toggle to isolated Test Data sandbox & verify realistic dashboards
        await page.getByRole('group', { name: 'Data workspace mode' }).getByRole('button', { name: /Test/i }).click();
        await expect(page.getByText(/Viewing/i).getByText('Test Data')).toBeVisible();
        await expect(page.getByText('Wallets')).toBeVisible();
        await expect(page.getByText('Spending Breakdown')).toBeVisible();

        // 4. Budgets page + Paid in full fixed categories
        await page.goto('/planner');
        await expect(page.getByText('Paid in full').first()).toBeVisible();
        const budgetOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(budgetOverflow).toBeTruthy();

        // 5. Future Plan page (right below Budgets) across Day / Week / Month / Year
        await page.goto('/future');
        await expect(page.getByRole('heading', { name: 'Future Plan' })).toBeVisible();
        await page.getByRole('button', { name: 'Day' }).click();
        await expect(page.getByText('Day Cashflow Projection')).toBeVisible();
        await page.getByRole('button', { name: 'Week' }).click();
        await expect(page.getByText('This Week', { exact: true }).first()).toBeVisible();
        await page.getByRole('button', { name: 'Year' }).click();
        await expect(page.getByText(/Annual Roadmap/i).first()).toBeVisible();
        const futureOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(futureOverflow).toBeTruthy();

        // 6. Timeline search + Import Excel modal opens cleanly
        await page.goto('/expenses');
        await expect(page.getByText('Morning Espresso')).toBeVisible();
        await page.getByRole('button', { name: 'Import Excel' }).click();
        await expect(page.getByRole('dialog', { name: /Import from Excel/i })).toBeVisible();
        await page.getByRole('button', { name: 'Close' }).click();

        await page.getByPlaceholder(/Search expenses/i).fill('Espresso');
        await expect(page.getByText('1 transaction')).toBeVisible();
        const timelineOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(timelineOverflow).toBeTruthy();

        // 7. Switching back to Live preserves exact real expense without Demo pollution
        await page.getByRole('group', { name: 'Data workspace mode' }).getByRole('button', { name: 'Live' }).click();
        await page.goto('/');
        await expect(page.getByText('Playwright Groceries')).toBeVisible();
        await expect(page.getByText('Morning Espresso')).toBeHidden();

        // 8. Insights + 50/30/20 + Simulator
        await page.goto('/insights');
        await expect(page.getByText('50 / 30 / 20 Balance')).toBeVisible();
        await expect(page.getByText('Smart Saving Advice')).toBeVisible();
        const insightsOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(insightsOverflow).toBeTruthy();

        // 9. Unknown route renders NotFound fallback
        await page.goto('/unknown-page-check');
        await expect(page.getByText('Page not found')).toBeVisible();

        // 10. Theme toggle persists across reload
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
