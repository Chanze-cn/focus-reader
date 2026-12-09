import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '~~': fileURLToPath(new URL('.', import.meta.url)),
    },
  },
  test: {
    setupFiles: ['tests/setup.ts'],
    coverage: {
      include: ['src/core/**/*.ts', 'src/storage/**/*.ts'],
      thresholds: {
        'src/core/**': { lines: 85, branches: 85 },
        'src/core/detector/**': { lines: 90, branches: 90 },
        'src/core/site-rules/**': { lines: 90, branches: 90 },
        'src/core/tracker/**': { lines: 88, branches: 88 },
        'src/storage/**': { lines: 80 },
      },
    },
  },
});
