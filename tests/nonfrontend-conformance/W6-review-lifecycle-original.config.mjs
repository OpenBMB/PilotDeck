import assert from 'node:assert/strict';
import path from 'node:path';
import ts from 'typescript';

export default {
  root: path.resolve('ui'),
  cacheDir: path.resolve('.w6-review-lifecycle-original-vite-cache'),
  plugins: [{
    name: 'w6-await-original-router-shutdown',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('/server/review-acceptance-lifecycle.test.js')) return;
      const ast = ts.createSourceFile(id, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      const calls = [], deletions = [];
      const visit = node => {
        if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)
          && node.expression.expression.getText(ast) === 'router.shutdown') calls.push(node.expression);
        if (ts.isCallExpression(node) && node.expression.getText(ast) === 'projects.deleteProject') deletions.push(node);
        ts.forEachChild(node, visit);
      };
      visit(ast);
      assert.equal(calls.length, 1, 'only the original unawaited fixture finalizer is adapted');
      assert.equal(deletions.length, 1, 'only the original held-title deletion is adapted');
      const edits = [
        { start: calls[0].getStart(ast), end: calls[0].getStart(ast), text: 'await ' },
        { start: deletions[0].getStart(ast), end: deletions[0].end,
          text: `w6DeleteWithTitleDrain(() => ${deletions[0].getText(ast)}, signals, titles, target)` },
      ];
      let code = source;
      for (const edit of edits.sort((a, b) => b.start - a.start)) {
        code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
      }
      code += `\nasync function w6DeleteWithTitleDrain(remove, signals, titles, target) {
        const deleting = remove();
        deleting.catch(() => {});
        await vi.waitFor(() => expect(signals.get(target.sessionKey)?.aborted).toBe(true));
        titles.get(target.sessionKey)('Late deleted title');
        return deleting;
      }\n`;
      return { code, map: null };
    },
  }],
  test: {
    environment: 'node',
    include: ['server/review-acceptance-lifecycle.test.js'],
    setupFiles: [path.resolve('tests/nonfrontend-conformance/W6-review-queue-original.setup.mjs')],
    maxWorkers: 1,
    fileParallelism: false,
  },
};
