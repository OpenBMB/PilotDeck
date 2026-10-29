export default {
  test: {
    environment: 'node',
    include: ['tests/nonfrontend-conformance/W8-batch1-media-view-20261028.spec.mjs'],
    fileParallelism: false,
    maxWorkers: 1,
    cache: false,
    testTimeout: 5000,
  },
};
