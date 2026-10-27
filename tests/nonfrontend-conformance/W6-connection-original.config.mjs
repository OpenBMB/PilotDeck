export default {
  cacheDir: process.env.W6_REMEDIATION_SNAPSHOT + '/.w6-connection-vite-cache',
  test: {
    environment: 'node', maxWorkers: 1, fileParallelism: false,
    testTimeout: 15000, hookTimeout: 15000, cache: false,
    include: ['ui/server/services/gatewayConnectionCache.test.js'],
  },
};
