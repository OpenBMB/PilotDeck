import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-bridge-sending-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/pilotdeck-bridge.sending.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-bridge-sending-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
