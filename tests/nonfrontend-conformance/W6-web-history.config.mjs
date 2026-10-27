export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-history-cache',
  test: {
    environment: 'node', globals: true, maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'tests/nonfrontend-conformance/W6-web-history-boundaries.spec.mjs',
      'ui/server/routes/messages.test.js',
      'ui/server/services/regenerateLastMessage.test.js',
    ],
  },
};
