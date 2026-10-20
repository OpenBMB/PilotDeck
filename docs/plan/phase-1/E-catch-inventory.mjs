import ts from 'typescript';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const roots = ['src/adapters', 'src/cli', 'src/composition', 'src/extension', 'src/lifecycle', 'src/gateway', 'src/web', 'src/runtime', 'packages/sdk/src'];
const explicit = [
  'src/agent/sub/BackgroundSubagentRuntime.ts', 'src/agent/runtime/observation/TraceStore.ts',
  'src/agent/modules/protocol.ts', 'src/agent/modules/llm/hostModelInvokerPort.ts', 'src/agent/modules/llm/hostModelModule.ts',
  'src/context/compaction/CompactionPort.ts',
  'src/agent/loop/AgentLoopInput.ts', 'src/agent/loop/AgentTurnCapabilities.ts',
  'src/agent/loop/plugins/protocol.ts', 'src/agent/modules/lifecycle/hostLifecycleRuntime.ts',
  'scripts/dev-launcher.mjs', 'scripts/write-web-build-metadata.mjs', 'scripts/install-asr.mjs',
  'scripts/prepare-staffdeck-bindings.mjs', 'scripts/compose-limited-staffdeck-profile.mjs',
  'scripts/run-minimum-staffdeck-startup.mjs', 'scripts/check-node-runtime.mjs', 'scripts/update-web.mjs',
  'scripts/session-sandbox-delegated.mjs',
  'scripts/generate-frontend-modules.mjs', 'scripts/frontend-profile.mjs',
  'products/pilotdeck-staffdeck-sop/profiles/render-limited-20260928.mjs',
  'products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs',
];
const handoffs = new Map([
  ['src/agent/modules/transport/sessionOperationLedger.ts', 'A'],
  ['src/gateway/dialog/modelCatalog.ts', 'A'],
  ['src/agent/modules/budget/hostModelBudgetPort.ts', 'C'],
  ['src/agent/modules/llm/index.ts', 'C'],
]);
const manualCoverage = [
  { path: 'install.sh', owner: 'E', scope: 'installer shell and embedded generated launcher', disposition: 'existing E.md non-AST table; diagnostic fallback and terminal output guard reviewed', validation: 'prior bash -n and extracted helper 2/2; installation not executed' },
  { path: 'install.ps1', owner: 'E', scope: 'PowerShell installer and generated PowerShell launcher', disposition: 'existing E.md non-AST table; cleanup/download/port/ClawHub diagnostics reviewed', validation: 'PowerShell parser unavailable; Windows and installer execution unverified' },
  { path: 'products/pilotdeck-staffdeck-sop/scripts/export-composition.mjs', owner: 'E', scope: 'embedded generated healthcheck template only; outer JS remains in AST inventory', disposition: 'existing E.md non-AST table; HTTP/fetch failure logs before exit', validation: 'source review; no export, healthcheck or deployment execution this increment' },
  { path: 'scripts/update.sh', owner: 'E', scope: 'production update launcher', disposition: 'set -euo pipefail; exec update-web.mjs; no caught or suppressed failure', validation: 'bash -n only; update not executed' },
  { path: 'docker-entrypoint.sh', owner: 'E', scope: 'production Docker entrypoint selected by Dockerfile', disposition: 'set -euo pipefail; explicit stderr/exit for rejected configuration; exec supervisor; grep -q is a branch predicate, no suppressed exception handler', validation: 'bash -n only; container/config/deployment not executed' },
];
const paths = execFileSync('rg', ['--files', ...roots, 'src/agent/modules/transport'], { encoding: 'utf8' }).trim().split('\n');
const files = [...new Set([...paths, ...explicit])].filter(path => /\.(?:ts|tsx|mjs|cjs|js)$/.test(path)
  && !path.endsWith('.d.ts') && !/\.test\.|\.spec\./.test(path)
  && !handoffs.has(path)).sort();
const compact = value => value.replace(/\s+/g, ' ');
const diagnostic = /(?:logCaughtError|logLoopCatch|logCatch|logError|logScriptCatch|logExportCatch|report\w*(?:Error|Failure)|\bconsole\.(?:warn|error|debug|info|log)|stderr\??\.write|\.logger\.(?:warn|error|debug|info)|\.warn|\.error|\.debug|\.info)$/i;
const rows = [];
const settlementRows = [];
const inventory = [];
for (const path of files) {
  const code = readFileSync(path, 'utf8');
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, path.endsWith('tsx') ? ts.ScriptKind.TSX : undefined);
  const handlers = [];
  const settlements = [];
  function add(body, kind, location) {
    const calls = [];
    function walkLocal(node) {
      if (node !== body && (ts.isFunctionLike(node) || ts.isCatchClause(node))) return;
      if (ts.isCallExpression(node) && diagnostic.test(node.expression.getText(source))) calls.push(compact(node.getText(source)));
      ts.forEachChild(node, walkLocal);
    }
    walkLocal(body);
    const text = compact(body.getText(source));
    const disposition = calls.length ? 'direct diagnostic; branch review required'
      : text === 'finishReject' && path === 'packages/sdk/src/hook-server.ts' ? 'resolved: finishReject logs hook.callback.reject before reject'
      : path === 'scripts/check-node-runtime.mjs' && text.includes('fail(') ? 'resolved: fail writes console.error and exits'
      : /rawName = undefined|rawCode = undefined|name = undefined|code = undefined/.test(text) ? 'resolved: protected diagnostic field read; outer logger emits normalized error'
      : /Preserve .* semantics|No remaining reliable|No reliable diagnostic|stderr is unavailable|no reliable fallback remains/.test(text) ? 'resolved: terminal logger fallback cannot recurse'
      : 'manual resolution required';
    handlers.push({ line: source.getLineAndCharacterOfPosition(location.getStart(source)).line + 1, kind,
      diagnosticCalls: calls, body: text, disposition });
  }
  function walk(node) {
    if (ts.isCatchClause(node)) add(node.block, 'catch', node);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (name === 'allSettled') {
        let statement = node;
        while (statement.parent && !ts.isStatement(statement)) statement = statement.parent;
        const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
        const context = compact(statement.getText(source));
        settlements.push({ line, context, disposition: 'manual: inspect rejection-result consumer; E.md records current review' });
        settlementRows.push(`| ${path}:${line} | ${context.replaceAll('|', '\\|')} |`);
      }
      const callback = name === 'catch' ? node.arguments[0] : name === 'then' ? node.arguments[1] : undefined;
      if (callback) add(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback) ? callback.body : callback, name, node);
      if (path === 'scripts/session-sandbox-delegated.mjs' && name === 'once'
        && ts.isStringLiteral(node.arguments[0]) && node.arguments[0].text === 'error') {
        const callback = node.arguments[1];
        if (callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) add(callback.body, 'error callback', node);
      }
    }
    ts.forEachChild(node, walk);
  }
  walk(source);
  inventory.push({ path, handlers, settlements });
  for (const handler of handlers) rows.push(`| ${path}:${handler.line} | ${handler.kind} | ${handler.disposition} | ${handler.diagnosticCalls.map(call => call.replaceAll('|', '\\|')).join('; ')} |`);
}
writeFileSync('docs/plan/phase-1/E-catch-inventory.json', JSON.stringify(inventory, null, 2) + '\n');
writeFileSync('docs/plan/phase-1/E-catch-manual-coverage.json', JSON.stringify(manualCoverage, null, 2) + '\n');
writeFileSync('docs/plan/phase-1/E-catch-handlers.generated.md', '# E Handler Enumeration\n\nGenerated from the named worktree. Static enumeration is not dynamic acceptance. Shell/PowerShell and generated template bodies require the separate manual review in E.md. Nested functions are not credited to an outer handler. Files without handlers remain in E-catch-inventory.json.\n\n## Explicit Owner Handoffs\n\nThese files are excluded from E ownership and totals; their named owners supply coverage.\n\n| File | Owner |\n|---|---|\n' + [...handoffs].map(([path, owner]) => `| ${path} | ${owner} |`).join('\n') + '\n\n## Handlers\n\n| Handler | Kind | Static Disposition | Diagnostic Call |\n|---|---|---|---|\n' + rows.join('\n') + '\n\n## allSettled Result Consumers\n\nThese statements require manual review of their rejected-result consumers. See E.md for current review.\n\n| Location | Statement |\n|---|---|\n' + settlementRows.join('\n') + '\n');
const unresolved = inventory.flatMap(file => file.handlers.filter(handler => handler.disposition === 'manual resolution required').map(handler => ({ path: file.path, ...handler })));
process.stdout.write(JSON.stringify({ files: files.length, handlers: rows.length, allSettled: settlementRows.length, unresolved }, null, 2) + '\n');
