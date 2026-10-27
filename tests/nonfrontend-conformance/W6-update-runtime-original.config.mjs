import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-update-runtime-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/updateRuntime.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
