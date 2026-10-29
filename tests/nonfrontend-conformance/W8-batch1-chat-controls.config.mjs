export default {
  test: {
    environment: 'node',
    include: ['ui/server/pilotdeck-bridge.sending.test.js'],
    fileParallelism: false,
    maxWorkers: 1,
    cache: false,
    testTimeout: 5000,
  },
};
