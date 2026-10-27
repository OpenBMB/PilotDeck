import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

assert.ok(process.env.TMPDIR?.startsWith(process.env.W6_ARTIFACT_ROOT), 'W6 owned temporary-root wrapper required');
const file = resolve('tests/gateway/interaction-profile-composition.spec.ts');
const original = readFileSync(file, 'utf8');
assert.equal(original.split('  t.after(() => local.dispose());').length - 1, 6);
let adapted = original.replaceAll('  t.after(() => local.dispose());', '  resources.get(root).push(local);');
for (const id of ['headless-turn', 'legacy-headless-turn']) {
  const before = `        toolCallId: "${id}",`;
  assert.equal(adapted.split(before).length, 2);
  adapted = adapted.replace(before, `        turnId: "${id}",\n${before}`);
}
const cleanup = '  t.after(() => rm(root, { recursive: true, force: true }));';
assert.equal(adapted.split(cleanup).length, 2);
adapted = adapted.replace(cleanup, `  resources.set(root, []);
  t.after(async () => {
    try { for (const local of resources.get(root)) await local.dispose(); }
    finally { await rm(root, { recursive: true, force: true }); resources.delete(root); }
  });`);
const assertions = source => {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast).startsWith('assert.')) found.push(node.getText(ast));
    ts.forEachChild(node, visit);
  };
  visit(ast); return found;
};
assert.deepEqual(assertions(adapted), assertions(original), 'all original assertion expressions unchanged');
const ast = ts.createSourceFile(file, adapted, ts.ScriptTarget.Latest, true);
const edits = ast.statements.filter(ts.isImportDeclaration).filter(node => node.moduleSpecifier.text.startsWith('.'))
  .map(node => ({ start: node.moduleSpecifier.getStart(ast), end: node.moduleSpecifier.end,
    text: JSON.stringify(pathToFileURL(resolve(dirname(file), node.moduleSpecifier.text)).href) }));
for (const edit of edits.reverse()) adapted = adapted.slice(0, edit.start) + edit.text + adapted.slice(edit.end);
adapted = 'const resources = new Map();\n' + adapted;
const compiled = ts.transpileModule(adapted, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
console.log(JSON.stringify({ original: file, preservedAssertionExpressions: assertions(original).length, adaptation: 'Gateway disposal precedes owned temporary directory removal' }));
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
