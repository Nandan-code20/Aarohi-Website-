// Preview build: the real website + an in-browser pretend server. `npx vite build -c vite.demo.config.js`
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: '/',                       // the preview page has no /aarohi path
  define: { 'import.meta.env.VITE_PREVIEW': JSON.stringify('1') },
  plugins: [react()],
  resolve: { alias: [{ find: /^(\.\.?\/)api\.js$/, replacement: fileURLToPath(new URL('./src/demo/api-demo.js', import.meta.url)) }] },
  build: { outDir: 'dist-demo', assetsInlineLimit: 0, cssCodeSplit: false, modulePreload: false,
    rollupOptions: { input: 'demo.html', output: { inlineDynamicImports: true } } },
});
