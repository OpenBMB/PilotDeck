import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-terminal-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/terminalSessionRegistry.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
