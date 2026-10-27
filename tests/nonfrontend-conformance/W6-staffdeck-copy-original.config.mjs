import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-staffdeck-copy-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/routes/staffdeck-copy.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
