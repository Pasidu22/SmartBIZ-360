import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [react()],
    base: './',
    resolve: {
        alias: {
            // PouchDB has issues with Vite/Rollup defaults
            'pouchdb': 'pouchdb/dist/pouchdb.js',
        },
    },
    define: {
        // PouchDB expects global and process.env
        global: 'window',
        'process.env': {},
    },
    optimizeDeps: {
        include: ['pouchdb', 'pouchdb-find', 'pouchdb-upsert'],
    },
    build: {
        outDir: 'dist',
    },
    server: {
        port: 5173,
        strictPort: true,
        host: true, // Enable network access (LAN)
    },
})
