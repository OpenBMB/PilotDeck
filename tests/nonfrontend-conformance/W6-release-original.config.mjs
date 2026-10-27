import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-release-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/releaseService.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
