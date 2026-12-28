import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  // Sin data: URLs: la CSP (default-src 'self') las bloquea.
  build: { target: 'safari16', assetsInlineLimit: 0 },
});
