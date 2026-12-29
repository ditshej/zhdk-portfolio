/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { booksPlugin } from './tools/books-plugin';

// Tailscale host of the preview (bin/preview, CLAUDE.md "Preview"). Vite blocks unknown hosts.
const allowedHosts = ['mb-air.tailcf3294.ts.net'];

export default defineConfig({
  plugins: [booksPlugin()],
  build: { target: 'es2022' },
  server: { allowedHosts },
  preview: { allowedHosts },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      // Coverage gate for the pure core. DOM/WebGL code in src/app is covered by Playwright.
      include: ['src/core/**', 'src/i18n/**'],
      exclude: ['src/**/*.test.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
