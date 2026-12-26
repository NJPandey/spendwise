import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        include: ['test/**/*.test.ts'],
        testTimeout: 15000,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov', 'json-summary'],
            include: ['src/**/*.ts'],
            exclude: ['src/main.ts', 'src/index.ts'],
            thresholds: {
                statements: 70,
                branches: 55,
                functions: 65,
                lines: 70,
            },
        },
    },
});
