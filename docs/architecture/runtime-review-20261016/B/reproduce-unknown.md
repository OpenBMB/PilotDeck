# B Unknown 持久对照复跑

在本 worktree 根目录运行以下命令。需要现有 Node、tsx、TypeScript 依赖。命令只读取源码和原测试，内存转换两个场景；writer 使用临时目录，结束后删除。不会写生产代码、测试或协议文件。

本探针验证当前行为，不是通过验收的期望合同：accepted EOF 核对失败时，operation unknown 与宿主 error result 共存；显式 unknown final 正常写账、无 resolution 时，没有宿主结果。连接与模型仍是 fixture，只有 writer/ledger 和独立进程读盘为实际实现。它不运行原八个拒绝断言，也不改变其 0/8 记录。

```sh
node --import tsx --input-type=module <<'JS'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const src = new URL('./src/', import.meta.url).href;
let source = fs.readFileSync('tests/agent/modules/D-sidecar-unknown-failures.spec.ts', 'utf8');
function replaceOnce(before, after) {
  assert.equal(source.split(before).length, 2, 'fixture changed: ' + before);
  source = source.replace(before, after);
}
source = source.replaceAll('from "../../../src/', 'from "' + src).replaceAll('.js";', '.ts";');
source = `
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {JsonlTranscriptWriter} from '${src}session/transcript/JsonlTranscriptWriter.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
` + source;
replaceOnce('for (const mode of failureModes)', "for (const mode of ['reconciliation failed', 'unknown write failed'])");
replaceOnce('const transcript = new InMemoryTranscriptWriter();', `
const root = await mkdtemp(join(tmpdir(), 'b-unknown-reproduce-'));
const path = join(root, 'session.jsonl');
const transcript = new JsonlTranscriptWriter({path});
const durable = new SessionAgentLoopOperationLedger({sessionId: 'D-session', transcript});
`);
replaceOnce('const factory = createAgentLoopSidecarRuntimeFactory({', `
for (const key of ['recover', 'start', 'accept', 'terminal', 'resultUnknown', 'reconcile']) {
  if (key === 'reconcile' && mode === 'reconciliation failed') continue;
  ledger[key] = durable[key].bind(durable);
}
const factory = createAgentLoopSidecarRuntimeFactory({
`);
const before = source.indexOf('    await assert.rejects(async () => {');
const after = source.indexOf('\n  });', before);
assert.ok(before > 0 && after > before, 'fixture assertion block changed');
const reader = `
import {readTranscript} from '${src}session/transcript/TranscriptReader.ts';
import {SessionAgentLoopOperationLedger} from '${src}agent/modules/transport/sessionOperationLedger.ts';
const read = await readTranscript(process.env.B_UNKNOWN_PATH);
const start = read.entries.find(e => e.type === 'agent_loop_operation_started');
const ledger = new SessionAgentLoopOperationLedger({sessionId: 'D-session', transcript: {}, restoredEntries: read.entries});
const recovery = ledger.recover({...start, requestId: 'new-reader-request'});
console.log(JSON.stringify({
  pid: process.pid, diagnostics: read.diagnostics, entryCount: read.entries.length,
  operations: read.entries.filter(e => e.type.startsWith('agent_loop_operation_')),
  turnResults: read.entries.filter(e => e.type === 'turn_result').map(e => ({type: e.result.type, errors: e.result.errors})),
  recoveredState: recovery?.state, recoveredRequest: recovery?.unknown?.requestId,
}));
`;
source = source.slice(0, before) + `
try {
  let thrown;
  try {
    for await (const event of session.submit({type: 'text', text: 'run'}, {
      turnId: 'D-turn', execution: {runId: 'B-durable-run', operationId: 'B-durable-op'},
    })) events.push(event);
  } catch (error) { thrown = {code: error.code, message: error.message}; }
  await transcript.close();
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module'], {
    env: {...process.env, B_UNKNOWN_PATH: path}, stdio: ['pipe', 'pipe', 'pipe'],
  });
  let out = '', err = '';
  child.stdout.on('data', data => { out += data; });
  child.stderr.on('data', data => { err += data; });
  const exit = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({code, signal}));
  });
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  let result;
  try { child.stdin.end(${JSON.stringify(reader)}); result = await exit; }
  finally { clearTimeout(timer); }
  assert.equal(result.code, 0, err);
  const disk = JSON.parse(out);
  assert.notEqual(disk.pid, process.pid);
  assert.deepEqual(disk.diagnostics, []);
  assert.equal(executeCalls, 1);
  assert.equal(disk.operations.length, 3);
  assert.equal(disk.operations.filter(e => e.type === 'agent_loop_operation_terminal' && e.outcome === 'result_unknown').length, 1);
  assert.equal(disk.recoveredState, 'result_unknown');
  assert.equal(disk.recoveredRequest, disk.operations[0].requestId);
  const eof = mode === 'reconciliation failed';
  assert.equal(disk.turnResults.length, eof ? 1 : 0);
  assert.equal(events.filter(e => e.type === 'turn_completed').length, eof ? 1 : 0);
  if (eof) {
    assert.equal(thrown, undefined);
    assert.equal(disk.turnResults[0].type, 'error');
    assert.equal(disk.turnResults[0].errors[0].code, 'agent_invalid_state');
  } else assert.equal(thrown?.code, 'AGENT_LOOP_RESULT_UNKNOWN');
  console.log('B_UNKNOWN_DISK ' + JSON.stringify({
    scenario: eof ? 'accepted EOF; reconciler throws' : 'explicit unknown final; durable ledger works',
    executeCalls, thrown, entryCount: disk.entryCount, readerPid: disk.pid,
    recoveredState: disk.recoveredState, hostResults: disk.turnResults,
  }));
} finally {
  await transcript.close();
  await rm(root, {recursive: true, force: true});
  console.log('B_UNKNOWN_CLEANUP ' + mode);
}
` + source.slice(after);
const code = ts.transpileModule(source, {
  compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext},
}).outputText;
await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
JS
```

成功执行时 TAP 为 2/2，输出两条 `B_UNKNOWN_DISK` 和两条 cleanup。此成功表示观察到并核对了两种当前行为，不代表 unknown 缺陷已修复。fixture 接线字符串变化会显式失败，须重新审查后更新命令，不能静默放宽断言。

查询解释：宿主 `turn_result:error` 不足以结算原 operation；本探针中独立 ledger 查询仍是 `result_unknown`。不能据宿主 error 自动换 operationId 重做，也不能把没有 `turn_result` 推断为没有执行。旧业务事实与本次调用状态需分别核对。这里只记录审计解释，没有改变 SDK/Gateway 行为或公开协议。
