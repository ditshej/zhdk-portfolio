/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  build: { target: 'es2022' },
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
