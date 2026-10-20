import ts from 'typescript';
import { parse } from 'parse5';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

// Run from the named worktree root. Enumeration is evidence, not a coverage test.
const roots = ['src/agent', 'src/context', 'src/sop', 'src/pilot', 'src/status'];
const explicitBFiles = ['src/tool/scheduler/ConcurrentToolScheduler.ts'];
const paths = [...new Set([...execFileSync('rg', ['--files', ...roots], { encoding: 'utf8' }).trim().split('\n')
  .filter(p => /\.(ts|js|html)$/.test(p) && !p.endsWith('.d.ts') && !p.includes('/edgeclaw-memory-core/lib/')), ...explicitBFiles])];
function owner(path) {
  if (explicitBFiles.includes(path)) return 'B';
  if (path === 'src/agent/session/SteerMailbox.ts') return 'B';
  if (path === 'src/agent/modules/transport/sessionOperationLedger.ts') return 'A';
  if (path.startsWith('src/agent/session/') || [
    'src/agent/scope/AgentHandle.ts', 'src/agent/sub/SubAgentSession.ts', 'src/agent/sub/SubagentRuntimeComposition.ts',
    'src/agent/runtime/context/CommitReceipt.ts', 'src/agent/modules/context/durableContextRuntime.ts',
    'src/agent/modules/llm/durableModelInvokerPort.ts', 'src/agent/runtime/AgentRuntimeDependencies.ts',
    'src/agent/turn/TurnInputProcessor.ts', 'src/agent/turn/TurnRunner.ts', 'src/agent/turn/InputAdmission.ts',
    'src/agent/turn/TurnEnvironment.ts', 'src/agent/index.ts',
  ].includes(path)) return 'A';
  if (path.startsWith('src/agent/modules/transport/') || [
    'src/agent/sub/BackgroundSubagentRuntime.ts', 'src/agent/runtime/observation/TraceStore.ts',
    'src/agent/modules/protocol.ts', 'src/agent/loop/AgentTurnCapabilities.ts', 'src/agent/loop/AgentLoopInput.ts',
    'src/agent/loop/plugins/protocol.ts', 'src/context/compaction/CompactionPort.ts',
    'src/agent/modules/lifecycle/hostLifecycleRuntime.ts', 'src/agent/modules/llm/hostModelModule.ts',
    'src/agent/modules/llm/hostModelInvokerPort.ts',
  ].includes(path)) return 'E';
  if (path === 'src/agent/modules/budget/hostModelBudgetPort.ts') return 'C';
  if (path.startsWith('src/agent/modules/llm/')) return 'C';
  return 'B';
}
const files = [];
const compact = text => text.replace(/\s+/g, ' ');
const logging = /^(logLoopCatch|logCaughtError|logMemoryCatch|logMemoryError|logUiCatch|logAutoCompactFailure|reportEntitySinkFailure|reportObservationFailure|this\.warn|group\.owner\.reportSubscriberError)$/;
const loopKeys = ['sessionId', 'sessionKey', 'turnId', 'runId', 'operationId', 'invocationId', 'unitId', 'pluginId', 'stage', 'path'];
const contextKeys = ['sessionId', 'sessionKey', 'turnId', 'runId', 'operationId', 'taskId', 'projectKey', 'requestId', 'entryId', 'sequence'];
function diagnostic(call, source) {
  const helper = call.expression.getText(source);
  const arg = n => call.arguments[n]?.getText(source) ?? '';
  let level = 'warn', correlation = [];
  if (helper === 'logLoopCatch' || helper === 'logCaughtError') {
    level = helper === 'logLoopCatch' ? arg(2) || 'warn' : /expected:\s*true/.test(arg(3)) ? 'debug' : /expected:\s*false/.test(arg(3)) ? 'warn' : 'expected expression: debug / otherwise warn';
    const fields = arg(helper === 'logLoopCatch' ? 3 : 2);
    const keys = helper === 'logLoopCatch' ? loopKeys : contextKeys;
    correlation = keys.filter(key => new RegExp('(?:^|[\\s,{])' + key + '(?:\\s*[:,}])').test(fields));
    if (/identity\(frame\)/.test(fields)) correlation.push('sessionId', 'turnId');
    if (/\.\.\.this\.identity/.test(fields)) correlation.push('sessionId', 'turnId', 'runId');
    if (fields === 'invocation' || fields === 'execution') correlation.push('sessionId', 'turnId', 'runId');
    if (fields === 'execution') correlation.push('operationId?');
    if (fields === 'invocation') correlation.push('unitId', 'stage', 'invocationId');
    if (fields === 'binding') correlation.push('runId', 'operationId');
  } else if (helper === 'logAutoCompactFailure') correlation = ['sessionId', 'turnId', 'stage'];
  else if (helper === 'logMemoryCatch') level = arg(2) || 'warn';
  else if (helper === 'logMemoryError') level = arg(1);
  else if (helper === 'this.warn') correlation = ['sessionId', 'turnId', 'runId', 'unitId', 'stage', 'invocationId', 'path=fixed observer prefix'];
  return { helper, level: compact(level), correlation: [...new Set(correlation)].join(', ') || 'none retained' };
}
function enumerate(path, code, offset = 0) {
  const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);
  const handlers = [];
  const line = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 + offset;
  function add(body, kind, location) {
    const calls = [];
    const diagnostics = [];
    function local(node) {
      if (node !== body && (ts.isFunctionLike(node) || ts.isCatchClause(node))) return;
      if (ts.isCallExpression(node) && logging.test(node.expression.getText(source))) {
        calls.push(compact(node.getText(source)));
        diagnostics.push(diagnostic(node, source));
      }
      ts.forEachChild(node, local);
    }
    local(body);
    handlers.push({ kind, line: line(location), calls, diagnostics, body: compact(body.getText(source)) });
  }
  function walk(node) {
    if (ts.isCatchClause(node)) add(node.block, 'catch', node);
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      const callback = name === 'catch' ? node.arguments[0] : name === 'then' ? node.arguments[1] : undefined;
      if (callback) add(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback) ? callback.body : callback, name, node);
    }
    ts.forEachChild(node, walk);
  }
  walk(source);
  return handlers;
}
for (const path of paths.sort()) {
  const code = readFileSync(path, 'utf8');
  let handlers;
  if (path.endsWith('.html')) {
    handlers = [];
    function walk(node) {
      if (node.tagName === 'script' && node.sourceCodeLocation?.startTag && node.sourceCodeLocation?.endTag) {
        const start = node.sourceCodeLocation.startTag.endOffset;
        const end = node.sourceCodeLocation.endTag.startOffset;
        handlers.push(...enumerate(path, code.slice(start, end), code.slice(0, start).split('\n').length - 1));
      }
      for (const child of node.childNodes ?? []) walk(child);
    }
    walk(parse(code, { sourceCodeLocationInfo: true }));
  } else handlers = enumerate(path, code);
  const drainSites = [];
  if (explicitBFiles.includes(path)) {
    const source = ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true);
    function walk(node) {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 'Promise.allSettled') {
        drainSites.push({ kind: 'allSettled', line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
          body: compact(node.getText(source)), classification: 'finally drain of the same Promise.all tasks; no recovery or error conversion' });
      }
      ts.forEachChild(node, walk);
    }
    walk(source);
  }
  files.push({ path, owner: owner(path), handlers, ...(drainSites.length ? { drainSites } : {}) });
}
const output = new URL('./B-catch-inventory.json', import.meta.url);
writeFileSync(output, JSON.stringify(files, null, 2) + '\n');
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('|', '&#124;').replaceAll('`', '&#96;');
let md = '# B Catch Handler Appendix\n\n';
md += '机械生成逐条源码附录；人工判读、helper等级/关联字段与例外见 B-catch-inventory.md。body 为当前 handler 精确源码（仅压缩空白），直接保留 return/rethrow/fallback/drain 分支，不能将 calls 非空自动当作全分支覆盖证明。\n\n';
for (const file of files.filter(file => file.owner === 'B' && file.handlers.length)) {
  md += `## ${file.path}\n\n| 位置/种类 | 本层 helper/原参数 | 等级 | 实际保留关联字段 | 原业务处理源码（含日志） |\n|---|---|---|---|---|\n`;
  for (const h of file.handlers) md += `| ${h.line} ${h.kind} | ${escape(h.calls.join('; ') || '见人工例外表')} | ${escape(h.diagnostics.map(d => d.level).join('; ') || '底层保护/业务 continuation')} | ${escape(h.diagnostics.map(d => d.correlation).join('; ') || '见人工例外表')} | <code>${escape(h.body)}</code> |\n`;
  md += '\n';
}
md += '## Explicit B Drain Sites\n\n独立于 catch/rejection handler 计数；纯排空语义与无本层日志限制见人工主文。\n\n| 文件 | 行 | 种类 | 源码 | 分类 |\n|---|---|---|---|---|\n';
for (const f of files.filter(file => file.owner === 'B')) for (const d of f.drainSites ?? []) md += `| ${f.path} | ${d.line} | ${d.kind} | <code>${escape(d.body)}</code> | ${escape(d.classification)} |\n`;
md += '\n## File Manifest\n\n所有枚举文件，包括零 handler 和其他 owner。A/E/C 排除依据见主文；tool/scheduler/ConcurrentToolScheduler.ts 为五根外明确B整文件例外，其余D根不在本B枚举范围。\n\n| 文件 | owner | handler 数 |\n|---|---|---|\n';
for (const f of files) md += `| ${f.path} | ${f.owner} | ${f.handlers.length} |\n`;
writeFileSync(new URL('./B-catch-handlers.generated.md', import.meta.url), md);
const b = files.filter(file => file.owner === 'B');
console.log(JSON.stringify({ files: files.length, bFiles: b.length, bHandlers: b.reduce((n, f) => n + f.handlers.length, 0), zeroHandlerBFiles: b.filter(f => !f.handlers.length).length,
  explicitBDrainSites: b.reduce((n, f) => n + (f.drainSites?.length ?? 0), 0) }));
for (const f of b) for (const h of f.handlers) if (!h.calls.length) console.log(`${f.path}:${h.line} ${h.kind} ${h.body}`);
