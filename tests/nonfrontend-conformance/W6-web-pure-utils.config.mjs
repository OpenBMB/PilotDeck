export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-pure-utils-cache',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'ui/server/utils/cronJobSort.test.js',
      'ui/server/utils/defaultShell.test.js',
      'ui/server/utils/gatewayGrantResult.test.js',
      'ui/server/utils/pathSafety.test.js',
    ],
  },
};
