export default {
  test: {
    environment: 'node',
    include: ['ui/server/pilotdeck-bridge.test.js'],
    testNamePattern: /model block identity|gatewayEventToFrames agent status errors|Always-On turn notification forwarding/,
    fileParallelism: false,
    maxWorkers: 1,
    cache: false,
    testTimeout: 5000,
  },
};
