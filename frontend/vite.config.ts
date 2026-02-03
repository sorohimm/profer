import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const isStandalone = process.env.BUILD_STANDALONE === 'true';

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://localhost:8080',
                changeOrigin: true,
            },
        },
    },
    build: isStandalone ? {
        outDir: 'dist-standalone',
        emptyOutDir: true,
        rollupOptions: {
            input: {
                standalone: path.resolve(__dirname, 'standalone.html'),
            },
            output: {
                entryFileNames: 'assets/[name].js',
                chunkFileNames: 'assets/[name].js',
                assetFileNames: 'assets/[name].[ext]',
            },
        },
    } : {
        outDir: 'dist',
        emptyOutDir: true,
        rollupOptions: {
            output: {
                manualChunks: {
                    'vendor-react': ['react', 'react-dom'],
                    'vendor-d3': ['d3', 'd3-flame-graph'],
                },
            },
        },
    },
});
