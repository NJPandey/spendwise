import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4199);

export default defineConfig({
    testDir: './e2e',
    timeout: 30_000,
    expect: { timeout: 10_000 },
    fullyParallel: false,
    workers: 1,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: `DB_PATH=/tmp/spendwise-playwright.db NODE_ENV=production PORT=${PORT} node ../backend/dist/main.js`,
        url: `http://127.0.0.1:${PORT}/api/v1/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
    },
    projects: [
        {
            name: 'desktop-chrome',
            use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } },
        },
        {
            name: 'mobile-iphone',
            use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
        },
    ],
});
