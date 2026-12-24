import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const uiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export default defineConfig({
  testDir: '.', testMatch: ['bash-encoding.spec.mjs'],
  outputDir: '../../artifacts/bash-encoding/playwright',
  workers: 1,
  use: {
    channel: process.env.PILOTDECK_TEST_BROWSER_CHANNEL || undefined,
    baseURL: 'http://127.0.0.1:5273',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5273 --strictPort',
    cwd: uiRoot,
    url: 'http://127.0.0.1:5273/e2e/fixtures/streaming-scroll.html',
    reuseExistingServer: false,
  },
});
