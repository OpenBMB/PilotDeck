import assert from 'node:assert/strict';
import path from 'node:path';
import ts from 'typescript';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-config-original-vite-cache'),
  plugins: [{
    name: 'w6-opaque-config-revision',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('/services/pilotdeckConfig.js')) return;
      const ast = ts.createSourceFile(id, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      const functions = ast.statements.filter(node => ts.isFunctionDeclaration(node) && node.name?.text === 'configRevision');
      assert.equal(functions.length, 1);
      const body = functions[0].body;
      return { code: source.slice(0, body.getStart(ast)) + '{ return String(raw ?? ""); }' + source.slice(body.end), map: null };
    },
  }],
  test: {
    environment: 'node',
    include: ['server/services/pilotdeckConfig.test.js'],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
