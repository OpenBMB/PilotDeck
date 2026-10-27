import assert from 'node:assert/strict';
import path from 'node:path';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-projects-original-vite-cache'),
  plugins: [{ name: 'w6-project-sort-owned-root', enforce: 'pre', transform(source, id) {
    if (!id.endsWith('/server/projects.test.js')) return;
    const literal = "'/tmp/pilotdeck-project-sort-test'";
    assert.equal(source.split(literal).length, 2);
    return { code: source.replace(literal, 'process.env.W6_PROJECT_SORT_HOME'), map: null };
  } }],
  test: {
    environment: 'node',
    include: ['server/projects.test.js', '../tests/nonfrontend-conformance/W6-remediation-project-search-native.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-projects-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
