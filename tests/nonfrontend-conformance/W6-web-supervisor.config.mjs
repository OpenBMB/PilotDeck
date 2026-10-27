export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-supervisor-cache',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'ui/server/webRuntimeSupervisor.test.js',
      'ui/server/utils/processSpawn.test.js',
      'ui/server/pilotdeck-message.test.js',
    ],
  },
};
