import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    test: {
        globals: true,
        environment: 'jsdom',
        setupFiles: ['./tests/setup.js'],
        include: ['tests/**/*.test.{js,jsx}'],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov', 'json-summary'],
            include: ['src/utils/**/*.js', 'src/api/localCollabAdapter.js', 'src/components/ui/**/*.{js,jsx}', 'src/components/MonthSelector.jsx', 'src/components/CategoryBadge.jsx'],
            thresholds: {
                statements: 65,
                branches: 55,
                functions: 60,
                lines: 65,
            },
        },
    },
});
