export default {
  test: {
    environment: 'node', include: ['tests/nonfrontend-conformance/W8-startup-residuals.test.js'],
    fileParallelism: false, maxWorkers: 1, cache: false, testTimeout: 15000,
  },
};
