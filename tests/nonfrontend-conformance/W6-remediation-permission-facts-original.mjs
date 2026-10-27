import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

assert.ok(process.env.TMPDIR?.startsWith(process.env.W6_ARTIFACT_ROOT), 'W6 owned temporary-root wrapper required');
const file = resolve('tests/adapters/a2a/E-phase5-permission-facts.spec.ts');
const original = readFileSync(file, 'utf8');
let adapted = original;
for (const prefix of ['E-phase5-permission-', 'E-phase5-permission-commit-', 'E-phase5-cold-pending-']) {
  const before = JSON.stringify('/tmp/' + prefix);
  assert.equal(adapted.split(before).length, 2, 'one original temporary prefix per fixture');
  adapted = adapted.replace(before, JSON.stringify(join(process.env.TMPDIR, prefix)));
}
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
const compiled = ts.transpileModule(adapted, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
console.log(JSON.stringify({ original: file, preservedAssertionExpressions: assertions(original).length,
  adaptation: 'three explicit /tmp fixture prefixes relocated into W6 owned temporary root' }));
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
