export default {
  cacheDir: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/vite-cache',
  test: {
    environment: 'node',
    maxWorkers: 1,
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
    cache: false,
    include: [
      'ui/server/webRuntimeSupervisor.test.js',
      'ui/server/module-request-abort.test.js',
      'ui/server/services/terminalSessionRegistry.test.js',
      'ui/server/services/runtimeCoordination.test.js',
      'ui/server/services/gatewayConnectionCache.test.js',
      'ui/server/services/desktopRuntimeStop.test.js',
      'ui/server/services/updateRuntime.test.js',
      'ui/server/services/desktopUpdateNetwork.test.ts',
      'ui/server/routes/modules-host-capabilities.test.js',
      'ui/server/routes/modules-public-bridge.test.js',
      'ui/server/routes/modules-sdk.test.js',
      'ui/server/staffdeck-public-gateway.test.js'
    ]
  }
};

