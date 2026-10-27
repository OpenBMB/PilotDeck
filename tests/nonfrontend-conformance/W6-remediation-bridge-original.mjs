import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

assert.ok(process.env.W6_ARTIFACT_ROOT, 'Run through the W6 snapshot runner');
const originalPath = resolve('tests/gateway/bridge-interaction-reconnect.spec.ts');
const original = readFileSync(originalPath, 'utf8');
let adapted = original;
const replaceOnce = (before, after) => {
  assert.equal(adapted.split(before).length, 2, `unique fixture adaptation: ${before}`);
  adapted = adapted.replace(before, after);
};
replaceOnce('  process.env.PILOTDECK_ACTIVE_TURN_REPLAY_POLL_MS = "10";', '');
replaceOnce('await import(bridgeModulePath)', 'loadBridgeReplay()');
replaceOnce('  const bridgeModulePath = "../../ui/server/pilotdeck-bridge.js";', '');
replaceOnce('      return {\n        async *submit', '      return {\n        sessionId: sessionKey,\n        async *submit');
replaceOnce('    for (const client of clients) client.close();\n    gateway.dispose();\n    await server.close();',
  '    releaseTurn.resolve();\n    for (const client of clients) client.close();\n    try { await gateway.dispose(); } finally { await server.close(); }');
replaceOnce('  const replay = await reconnectBridgeInteraction({',
  '  t.after(() => loadBridgeReplayCleanup(state));\n  const replay = await reconnectBridgeInteraction({');

const assertions = source => {
  const ast = ts.createSourceFile('original.ts', source, ts.ScriptTarget.Latest, true);
  const result = [];
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(ast).startsWith('assert.')) result.push(node.getText(ast));
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return result;
};
assert.deepEqual(assertions(adapted), assertions(original), 'all original assertion expressions unchanged');
const ast = ts.createSourceFile(originalPath, adapted, ts.ScriptTarget.Latest, true);
const importEdits = ast.statements.filter(ts.isImportDeclaration).filter(node => node.moduleSpecifier.text.startsWith('.'))
  .map(node => ({ start: node.moduleSpecifier.getStart(ast), end: node.moduleSpecifier.end,
    text: JSON.stringify(pathToFileURL(resolve(dirname(originalPath), node.moduleSpecifier.text)).href) }));
for (const edit of importEdits.reverse()) adapted = adapted.slice(0, edit.start) + edit.text + adapted.slice(edit.end);
const runtimeUrl = pathToFileURL(resolve('tests/nonfrontend-conformance/W6-remediation-bridge-replay-runtime.mjs')).href;
adapted = `import { loadBridgeReplay } from ${JSON.stringify(runtimeUrl)};\nconst { clearActiveTurnReplayPolling: loadBridgeReplayCleanup } = loadBridgeReplay();\n` + adapted;
const compiled = ts.transpileModule(adapted, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
console.log(JSON.stringify({ original: originalPath, preservedAssertionExpressions: assertions(original).length,
  scope: 'original bridge replay/projection closure and native loopback Gateway; bootstrap excluded' }));
await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
