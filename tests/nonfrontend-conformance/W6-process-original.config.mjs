import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-process-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/utils/processTree.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
