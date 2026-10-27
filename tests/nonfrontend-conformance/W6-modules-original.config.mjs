import path from 'node:path';
export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-modules-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/routes/modules.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-modules-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
