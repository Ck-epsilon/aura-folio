import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: './',
  clearScreen: false,
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(projectRoot, 'index.html'),
        splash: resolve(projectRoot, 'splash.html'),
      },
    },
  },
  server: {
    strictPort: true,
    watch: {
      ignored: [
        '**/src-tauri/**',
        '**/release/**',
        '**/.*.tmpdir/**',
        '**/*.tmp',
      ],
    },
  },
});
