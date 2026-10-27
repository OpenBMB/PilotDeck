import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-update-command-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/webUpdateCommand.test.js'],
    testNamePattern: /^(?!authenticates an actual local HTTP update)/,
    maxWorkers: 1,
    fileParallelism: false,
  },
};
