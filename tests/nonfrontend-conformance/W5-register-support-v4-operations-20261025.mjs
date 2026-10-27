import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), p = 'products/pilotdeck-staffdeck-sop/';
const read = file => readFileSync(join(root, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle)); assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const backend = p + 'SOP_V4_BACKEND.zh-CN.md', source = p + 'SOP_V4_SOURCE_ACCEPTANCE.zh-CN.md', decoupled = p + 'SOP_V4_DECOUPLED_ACCEPTANCE.zh-CN.md';
const execution = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py', host = 'src/sop/execution/SopExecutionHost.ts';
const documents = [
  { file: backend, scope: 'Full backend document read;selected operations/recovery/tool examples traced;not every route or model/error schedule',
    anchors: [anchor(backend, '只运行一个 PilotDeck 执行宿主'), anchor(backend, '拒绝旧租约提交与自动重放'),
      anchor(backend, 'SDK 事件订阅通过 Gateway 游标轮询'),
      anchor('src/pilot/config/parseModulesConfig.ts', 'return parseSopV4(value, pilotHome, diagnostics)'),
      anchor('src/sop/execution/localSopV4.ts', 'const child = spawn(options.python'),
      anchor('src/sop/execution/localSopV4.ts', 'SOP_V4_MAX_CONCURRENCY: String(options.maxConcurrency ?? 32)'),
      anchor(host, 'private readonly heartbeatMs = 10_000'), anchor(host, 'if (response.cancelRequested) controller.abort()'),
      anchor(execution, '"until": self.now() + 60'), anchor(execution, 'def leased(self, call_id, token, reconcile=False)'),
      anchor(execution, '(call["status"] == "result_unknown"'), anchor(execution, 'self.leased(call_id, data["leaseToken"], reconcile=True)'),
      anchor('packages/sop-runtime/tests/test_execution_v4.py', 'self.finish(call, leaseToken="wrong-token")'),
      anchor('packages/sop-runtime/tests/test_execution_v4.py', 'self.finish(call, output={"late": "confirmed"})'),
      anchor('src/sop/execution/sopExecutionTools.ts', 'name === "sop_result" && value.limit === undefined'),
      anchor('packages/sdk/src/client.ts', 'let after = options?.after ?? 0'),
      anchor('packages/sdk/src/client.ts', 'const tail = await request("sop_execution"')],
    supported: 'Declared single-host/worker deployment is distinct from required Cron multiple writers. Managed startup spawns prepared Python/uvicorn with explicit token/database/cap32 and no installer. Runtime issues60s leases;host defaults10s heartbeat and requests AbortController cancellation on cancel flag/heartbeat refusal. Six tool descriptors expose listed operations,default result tool requests status summary and explicit limit requests results. SDK events polls Gateway,then rereads tail before finishing terminal status. Earlier feature-doc report supplies bounded definition/input/model/concurrency/approval mapping;not rerun here.',
    issues: ['Recovery prose unconditionally says expired/old lease submissions refuse. Current submit uses reconcile=True and accepts matching original token while still running or when result_unknown specifically arose from SOP_LEASE_EXPIRED,even after expiry;wrong token refuses. Existing test explicitly confirms late matching-token result. Document must distinguish heartbeat/new ownership rejection from same-owner result reconciliation.',
      'Cancellation statement longest about10s is configured heartbeat cadence,not a hard physical completion bound. In-flight HTTP/host scheduling and cooperative AgentSession/provider cancellation are not bounded by this source read. No new product defect inferred.'],
    remaining: 'Complete error/status schema,all requestId semantics,hard cancellation/resource release,physical side effects,all stream/pagination schedules and target environment remain outside this source review. No runtime service or foreign model call.' },
  { file: source, scope: 'Full historical source/seven-slot report read;provenance and successor scope only',
    anchors: [anchor(source, '本文件保留最初源码/插拔验收记录'), anchor(source, '外部 Tools/Context/Skills/Knowledge/Model Provider 是确定性协议夹具'),
      anchor(source, '本次没有用它替代源码测试'), anchor(source, '本次改动尚未提交或推送'),
      anchor(source, 'SOP_V4_BACKEND.zh-CN.md#本机源码部署与插拔验收')],
    supported: 'Opening successor explicitly retires original environment-only enablement and old inaccurate v4 module-status observation. Report separates deterministic external protocol fixture matrix from claimed actual model business,labels same-version native/sidecar comparison and preserves failure directories. Historical parity commands and receipts were read only;no parity skill/workload invoked.',
    issues: ['Link to SOP_V4_BACKEND.zh-CN.md#本机源码部署与插拔验收 points at a heading absent from current backend document. File exists but this historical fragment no longer locates startup/stop instructions.'],
    remaining: '33/33 matrix,13 regressions,53x2 parity,real-model/file/approval sessions and all private paths remain historical assertions at their original candidate. No source/deployment/browser/sidecar/parity rerun or private artifact inspection.' },
  { file: decoupled, scope: 'Full dated decoupled/startup report read;topology/performance claim applicability only',
    anchors: [anchor(decoupled, '本报告只声明本机实际执行结果'), anchor(decoupled, 'start 不安装、不构建、不下载'),
      anchor(decoupled, '不是 OS 冷缓存测试'), anchor(decoupled, '该矩阵的外部 KM 是协议夹具'),
      anchor(decoupled, 'Compose 脚本默认项目'), anchor(decoupled, '未验收公网生产域名/TLS')],
    supported: 'Report dates exact dirty candidate,distinguishes prepared dependencies/build stage from startup10-round measurements and model response,distinguishes protocol-fixture matrix from claimed actual KM/model flows,and notes source/Compose scripts restart dedicated deployments. Single-host original scope and excluded PDF/OCR/enterprise/public TLS/distributed targets are explicit.',
    issues: [], remaining: '44/44,30/30,11/11,managed2/2,33/33,real KM/model/browser/auth,Compose health/restart and maximum2.099s are original author reports only. Do not import them as current W5 acceptance or contact preserved service URLs. No credentials/private owner-login/config reads,deploy/build/install/restart or benchmark.' },
];
const snippets = [];
for (const match of read(backend).matchAll(/```(json|yaml)\n([\s\S]*?)```/g)) {
  const value = match[1] === 'json' ? JSON.parse(match[2]) : parseYaml(match[2]); assert.ok(value && typeof value === 'object');
  snippets.push({ language: match[1], parsed: true, executed: false });
}
assert.equal(snippets.length, 4);
assert.equal(read(backend).includes('## 本机源码部署与插拔验收'), false);
for (const d of documents) {
  d.inputs = [...new Set([d.file, ...d.anchors.map(a => a.file)])].map(file => { const stat = statSync(join(root, file)); return { file, size: stat.size, mtime_ms: stat.mtimeMs }; });
  d.whole_clause_pass = false;
}
const report = 'reviews/support-v4-operations-applicability-20261025.md';
const evidence = { status: 'THREE_V4_OPERATIONS_HISTORICAL_APPLICABILITY_REVIEWS', documents, snippets, behavior_runs_added: 0,
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1097);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 539);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 SOP V4 Operations Applicability\n\n' + documents.map(d => d.file + '\n\n' + d.supported + '\n\n' + d.issues.join(' ') + '\n\n' + d.remaining).join('\n\n') + '\n\nFour JSON/YAML snippets parsed without execution. No production/document repair,canonical defect,behavior run,build/install/private artifact access or E04/E05 recount.1097 runs/540 queue/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0;local exhaustion not proven.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-V4-OPERATIONS-20261025', status: evidence.status, report,
  owner_disposition: 'LEASE_RECONCILIATION_PROSE_AND_STALE_FRAGMENT_NEED_DOCUMENT_OWNER', whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-V4-OPERATIONS-20261025', report, production: [], behavior_runs_added: 0, runs: 1097, coordination: 540, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_v4_operations_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Three V4 operations/source/decoupled docs:matching-token late reconciliation contradicts blanket stale-lease refusal;stale source fragment retained,4 snippets parsed,no execution.1097 runs/540 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ documents: documents.length, snippets: snippets.length, linked, runs: 1097, coordination: 540 }));
