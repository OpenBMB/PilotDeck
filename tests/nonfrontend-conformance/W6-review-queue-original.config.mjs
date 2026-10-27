import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-review-queue-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/review-acceptance-lifecycle.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-review-queue-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
