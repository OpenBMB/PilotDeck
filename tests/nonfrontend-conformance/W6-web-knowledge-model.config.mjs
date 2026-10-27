export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-knowledge-model-cache',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'ui/server/routes/knowledge-capabilities.test.js',
      'ui/server/routes/knowledge-core.test.js',
      'ui/server/routes/models.test.js',
    ],
  },
};
