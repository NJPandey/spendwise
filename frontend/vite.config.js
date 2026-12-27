import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    base: globalThis.process?.env?.VITE_BASE_PATH || '/',
    plugins: [react()],
    build: {
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules')) {
                        if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) {
                            return 'react-vendor';
                        }
                        if (id.includes('/recharts/') || id.includes('/d3-')) {
                            return 'charts';
                        }
                        if (id.includes('/lucide-react/')) {
                            return 'icons';
                        }
                    }
                    return undefined;
                },
            },
        },
    },
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:4000',
                changeOrigin: true,
            },
        },
    },
});
