import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The site lives at www.dsfindia.org/aarohi, so everything is built for the /aarohi/ path.
// Change with VITE_BASE (e.g. VITE_BASE=/ for a site of its own); the server's BASE_PATH must match.
// In development the API runs on :3000 (cd ../server && npm start); Vite proxies to it.
const base = process.env.VITE_BASE || '/aarohi/';
export default defineConfig({
  base,
  plugins: [react()],
  server: { port: 5173, proxy: { [`${base}api`]: 'http://localhost:3000', [`${base}uploads`]: 'http://localhost:3000' } },
  build: { outDir: 'dist', sourcemap: false },
});
