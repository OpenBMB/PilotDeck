import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-connection-tasks-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/connectionTestTasks.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
