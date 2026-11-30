import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Never let the local Vite server expose web/public directly; the Worker
  // must authorize the same data URLs used by production.
  publicDir: false,
  // Local Worker development. Production serves the API and private files
  // through the same authenticated Worker.
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/data': 'http://127.0.0.1:8787',
      '/dev': 'http://127.0.0.1:8787',
      '/rasters': 'http://127.0.0.1:8787',
      '/basemap': 'http://127.0.0.1:8787',
    },
  },
})
