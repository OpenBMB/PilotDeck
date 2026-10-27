import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

assert.ok(process.env.W6_ARTIFACT_ROOT, 'Run through W6 snapshot runner and owned temporary-root wrapper');
assert.ok(process.env.TMPDIR?.startsWith(process.env.W6_ARTIFACT_ROOT));
const file = resolve('tests/gateway/weixin-nonblocking-login.spec.ts');
const original = readFileSync(file, 'utf8');
let adapted = original;
const replaceOnce = (before, after) => {
  assert.equal(adapted.split(before).length, 2, `unique original fixture adaptation: ${before}`);
  adapted = adapted.replace(before, after);
};
replaceOnce('  const updates: Array<', `  let releaseLogin;
  const loginGate = new Promise(resolve => { releaseLogin = resolve; });
  let cleanupHandle;
  t.after(async () => { releaseLogin({ baseUrl: 'https://fixture.invalid', botToken: 'unused', accountId: 'unused' }); await cleanupHandle?.stop('fixture-cleanup'); });
  const updates: Array<`);
replaceOnce('      return new Promise(() => undefined);', '      return loginGate;');
replaceOnce('  assert.notEqual(handle, "timeout");', '  if (handle !== "timeout") cleanupHandle = handle;\n  assert.notEqual(handle, "timeout");');
replaceOnce('  await (handle as Awaited<ReturnType<WeixinChannel["start"]>>).stop("test");', `  const stopping = (handle as Awaited<ReturnType<WeixinChannel["start"]>>).stop("test");
  let stopped = false;
  void stopping.then(() => { stopped = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stopped, false, 'stop waits original admitted login');
  releaseLogin({ baseUrl: 'https://fixture.invalid', botToken: 'unused', accountId: 'unused' });
  await stopping;`);
const assertionExpressions = source => {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const result = [];
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast).startsWith('assert.')) result.push(node.getText(ast));
    ts.forEachChild(node, visit);
  };
  visit(ast); return result;
};
for (const expression of assertionExpressions(original)) assert.ok(assertionExpressions(adapted).includes(expression), 'preserve original assertion: ' + expression);
const ast = ts.createSourceFile(file, adapted, ts.ScriptTarget.Latest, true);
const edits = ast.statements.filter(ts.isImportDeclaration).filter(node => node.moduleSpecifier.text.startsWith('.'))
  .map(node => ({ start: node.moduleSpecifier.getStart(ast), end: node.moduleSpecifier.end,
    text: JSON.stringify(pathToFileURL(resolve(dirname(file), node.moduleSpecifier.text)).href) }));
for (const edit of edits.reverse()) adapted = adapted.slice(0, edit.start) + edit.text + adapted.slice(edit.end);
const compiled = ts.transpileModule(adapted, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
console.log(JSON.stringify({ original: file, preservedAssertionExpressions: assertionExpressions(original).length,
  scope: 'original native status and injected held QR login; stop before controlled late result' }));
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
