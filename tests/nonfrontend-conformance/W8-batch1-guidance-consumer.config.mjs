export default {
  test: {
    environment: 'jsdom',
    include: ['tests/nonfrontend-conformance/W8-batch1-guidance-consumer-20261028.spec.mjs'],
    fileParallelism: false,
    maxWorkers: 1,
    cache: false,
    testTimeout: 15000,
  },
};
