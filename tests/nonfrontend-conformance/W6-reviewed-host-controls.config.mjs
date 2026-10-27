export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-host-controls',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: [
      'ui/server/native-sop-service.test.mjs',
      'ui/server/routes/webUpdate.test.js',
      'ui/server/services/desktopApplicationMenu.test.ts',
      'ui/server/services/desktopRendererRecovery.test.ts',
      'ui/server/services/desktopUpdates.spec.ts',
      'ui/server/services/windowsCaptionMenu.test.ts',
      'ui/server/services/updateRuntime.test.js',
    ],
  },
};
