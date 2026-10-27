import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-desktop-updates-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/desktopUpdates.spec.ts'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
