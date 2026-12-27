import { test, expect } from '@playwright/test';

test.describe('SpendWise E2E', () => {
    test('guest walkthrough defaults to test data, then signed-in users get isolated private real workspaces', async ({ page, isMobile }, testInfo) => {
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

        const tag = `${testInfo.project.name}-${Date.now()}`;
        const aliceEmail = `alice-${tag}@example.com`;
        const bobEmail = `bob-${tag}@example.com`;

        // 1. Unauthenticated guest lands in Demo Mode by default
        await page.goto('/');
        await expect(page.getByText(/Exploring Demo Mode/i)).toBeVisible();
        await expect(page.getByText('Wallets')).toBeVisible();
        await expect(page.getByText('Spending Breakdown')).toBeVisible();

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
        expect(overflow).toBeTruthy();

        // 2. Budgets page + Paid in full fixed categories in Walkthrough
        await page.goto('/planner');
        await expect(page.getByText('Paid in full').first()).toBeVisible();

        // 3. Forecast page (right below Budgets) across Day / Week / Month / Year
        await page.goto('/future');
        await expect(page.getByRole('heading', { name: 'Forecast' })).toBeVisible();
        await page.getByRole('tab', { name: 'Day' }).click();
        await expect(page.getByText('Day Cashflow Projection')).toBeVisible();
        await page.getByRole('tab', { name: 'Week' }).click();
        await expect(page.getByText('This Week', { exact: true }).first()).toBeVisible();
        await page.getByRole('tab', { name: 'Year' }).click();
        await expect(page.getByText(/Annual Roadmap/i).first()).toBeVisible();

        // 4. Splitwise & Event Planner in Walkthrough mode
        await page.goto('/splits');
        await expect(page.getByRole('heading', { name: 'Splitwise' })).toBeVisible();
        await expect(page.getByText('Goa Friends Trip').first()).toBeVisible();

        await page.goto('/events');
        await expect(page.getByRole('heading', { name: 'Event Planner' })).toBeVisible();
        await expect(page.getByText('Mehta-Sharma Wedding Plan').first()).toBeVisible();

        // 5. Timeline search + Import Excel modal opens cleanly
        await page.goto('/expenses');
        await expect(page.getByText('Morning Espresso')).toBeVisible();
        await page.getByRole('button', { name: 'Import Excel' }).click();
        await expect(page.getByRole('dialog', { name: /Import from Excel/i })).toBeVisible();
        await page.getByRole('button', { name: 'Close' }).click();

        await page.getByPlaceholder(/Search expenses/i).fill('Espresso');
        await expect(page.getByText('1 transaction')).toBeVisible();

        // 5. Alice creates an account -> NO walkthrough banner, 100% empty private workspace
        await page.goto('/');
        if (isMobile) {
            await page.getByRole('button', { name: 'Create Free Account' }).click();
        } else {
            await page.getByRole('button', { name: /Sign Up/i }).click();
        }
        const authDialog = page.getByRole('dialog', { name: /Create your private tracker/i });
        await expect(authDialog).toBeVisible();
        await authDialog.getByPlaceholder(/Anjani Pandey/i).fill('Alice Real');
        await authDialog.getByPlaceholder(/you@example.com/i).fill(aliceEmail);
        await authDialog.getByPlaceholder(/At least 8 characters/i).fill('AlicePass123!');
        await authDialog.getByRole('button', { name: 'Create Free Account' }).click();
        await expect(authDialog).toBeHidden();

        // No demo mode banner once signed in, and starts completely empty!
        await expect(page.getByText(/Exploring Demo Mode/i)).toBeHidden();
        await expect(page.getByText('STEP 01')).toBeVisible();
        await expect(page.getByText('Morning Espresso')).toBeHidden();

        // Quick-add real expense for Alice & verify persistence across reload
        if (isMobile) {
            await page.getByRole('button', { name: 'Add expense' }).first().click();
        } else {
            await page.getByRole('button', { name: 'Add Expense' }).first().click();
        }
        const drawer = page.getByRole('dialog');
        await drawer.getByRole('button', { name: '+500' }).click();
        await drawer.getByLabel(/Note \/ Title/i).fill('Alice Real Groceries');
        await drawer.getByRole('button', { name: 'Save Expense' }).click();
        await expect(drawer).toBeHidden();
        await expect(page.getByText('Alice Real Groceries')).toBeVisible();

        await page.reload();
        await expect(page.getByText('Alice Real Groceries')).toBeVisible();

        // 6. Sign out -> returns to Demo Mode
        await page.getByRole('button', { name: 'Sign out' }).click();
        await expect(page.getByText(/Exploring Demo Mode/i)).toBeVisible();
        await expect(page.getByText('Alice Real Groceries')).toBeHidden();

        // 7. Bob creates an account -> completely isolated from Alice AND Test Data
        await page.getByRole('button', { name: 'Create Free Account' }).click();
        const bobDialog = page.getByRole('dialog', { name: /Create your private tracker/i });
        await bobDialog.getByPlaceholder(/Anjani Pandey/i).fill('Bob Real');
        await bobDialog.getByPlaceholder(/you@example.com/i).fill(bobEmail);
        await bobDialog.getByPlaceholder(/At least 8 characters/i).fill('BobPass456!');
        await bobDialog.getByRole('button', { name: 'Create Free Account' }).click();
        await expect(bobDialog).toBeHidden();

        await expect(page.getByText('STEP 01')).toBeVisible();
        await expect(page.getByText('Alice Real Groceries')).toBeHidden();

        // 8. Theme toggle persists & Account tab renders active session
        await page.goto('/settings?tab=account');
        await expect(page.getByRole('heading', { name: /Active Sessions/i })).toBeVisible();
        await page.goto('/settings?tab=appearance');
        await page.getByRole('switch').click();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

        expect(consoleErrors, consoleErrors.join('\n')).toEqual([]);
        expect(pageErrors, pageErrors.join('\n')).toEqual([]);
        expect(failedRequests, failedRequests.join('\n')).toEqual([]);
    });
});
