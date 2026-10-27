export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-reviewed-helpers-cache',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'ui/server/projectUpdateScheduler.test.js',
      'ui/server/services/connectionTestTasks.test.js',
      'ui/server/services/terminalPtyPort.test.js',
    ],
  },
};
