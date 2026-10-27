import path from 'node:path';
export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-spreadsheet-original-vite-cache'),
  test: {
    environment: 'node',
    include: ['server/services/spreadsheetPreview.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-spreadsheet-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
