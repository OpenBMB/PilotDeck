export default {
  test: {
    environment: 'node',
    include: ['ui/server/pilotdeck-bridge.test.js'],
    testNamePattern: /Gateway interaction replay/,
    fileParallelism: false,
    maxWorkers: 1,
    cache: false,
    testTimeout: 5000,
  },
};
