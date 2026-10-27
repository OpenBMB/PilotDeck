import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(join(root, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), i = lines.findIndex(line => line.includes(needle)); assert.ok(i >= 0, file + ':' + needle); return { file, line: i + 1, text: lines[i].trim() }; };
const p = 'products/pilotdeck-staffdeck-sop/';
const execution = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py';
const api = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_api_v4.py';
const storage = 'packages/sop-runtime/src/staffdeck_sop_runtime/storage.py';
const operations = 'src/composition/knowledgeCoreOperations.mjs';
const gateway = 'src/cli/createLocalGateway.ts';
const documents = [
  { file: p + 'SOP_FEATURES.zh-CN.md', status: 'V4_FEATURE_DESCRIPTION_HAS_BOUNDED_CURRENT_SOURCE_CORRESPONDENCE',
    anchors: [anchor(p + 'SOP_FEATURES.zh-CN.md', '默认并发为 8'), anchor(p + 'SOP_FEATURES.zh-CN.md', '多宿主分布式执行'),
      anchor(execution, 'data.get("concurrency", min(8, self.maximum))'), anchor(execution, 'if sop_id in path or len(path) >= 8:'),
      anchor(execution, 'node.get("model") or run["model"]'), anchor(execution, 'children = sorted('),
      anchor(execution, 'unknown outcomes cannot be retried'), anchor(execution, 'Host result unknown; automatic replay forbidden'),
      anchor(execution, 'Approval subject differs from pinned assignee'), anchor(api, 'request.headers.get("last-event-id")'),
      anchor(storage, 'published versions are immutable'), anchor(gateway, 'SOP_APPROVAL_UNAVAILABLE'),
      anchor(gateway, 'sessionKey: `sop-v4:${call.runId}:${call.id}:${call.attempt}`'),
      anchor('src/sop/execution/createSopNodeExecutor.ts', 'call.model ?? options.defaultModel(call.scope)'),
      anchor('src/sop/execution/createSopNodeExecutor.ts', 'sopInlineAttachments'),
      anchor('src/sop/execution/sopExecutionTools.ts', 'SOP_EXECUTION_TOOLS ='),
      anchor('src/sop/execution/localSopV4.ts', 'SOP_V4_MAX_CONCURRENCY: String(options.maxConcurrency ?? 32)')],
    supported: 'v4 definitions and published versions are fixed;recursive SOP IDs or path depth>=8 refuse. Batch and foreach accept at most10000 unique keyed object inputs. Default run concurrency is min(8,deployment maximum),standard maximum32;claim enforces shared host/run/ancestor child limits and waiting calls do not count as running. Children/results sort by original index. Default inputs are originalQuery/handoffText/files plus current item;history and attachment bodies require explicit selection. Node model then run model then current project default;Gateway validates models/tools before admission and each call. Per-call/attempt session keys and result directories isolate execution conversations/results. Source retains failure-only explicit leaf retry,lease-expiry result_unknown,approval assignee match,disabled-authority preflight refusal,SQLite state/event records and cursor/SSE event readback.',
    issues: [],
    remaining: 'Source correspondence only,zero new behavior execution. No1000-file throughput,all graph/model/provider failure paths,process-kill recovery,physical cancellation/side-effect rollback,complete subscription delivery or deployment acceptance. Node policy saying unavailable model clearly fails requires real provider failure evidence;source preflight and explicit modelOverride alone do not prove every provider schedule. Single-host design is explicit;do not import Cron multiwriter requirement into SOP execution. No visual UI claim reviewed.' },
  { file: p + 'KM_FEATURES.zh-CN.md', status: 'HOST_BINDING_FEATURE_GATES_SUPPORTED_EXTERNAL_KM_INTERNALS_REMAIN_UNVERIFIED',
    anchors: [anchor(p + 'KM_FEATURES.zh-CN.md', '标准组合默认只给 Agent 开放查询和引用解析'),
      anchor(p + 'KM_FEATURES.zh-CN.md', '默认关闭外部发布'),
      anchor(p + 'profiles/independent-v4-local.yaml', 'agentMethods: [query, resolve_citation]'),
      anchor(p + 'scripts/independent-services.mjs', "preset: 'full', modules: { authentication: true, publication: false }"),
      anchor(p + 'scripts/independent-services.mjs', 'Compose Knowledge publication requires an external publisher'),
      anchor(p + 'scripts/independent-services.mjs', "knowledgeRoot : join(root, 'packages/sop-runtime')"),
      anchor(operations, "Knowledge binding is read-only"), anchor(operations, "Knowledge identity comes from its binding"),
      anchor(operations, "expected_updated_at is required"), anchor(operations, "Space module is disabled"),
      anchor(operations, "Knowledge space permission denied"), anchor(operations, "unavailable in the service configuration"),
      anchor(operations, 'body.use_model ??= true')],
    supported: 'Standard local profile declares query/resolve_citation only for Agent despite broader configured host operation registry. Compose default Knowledge config enables authentication with full preset and disables publication;explicit custom publication true refuses export. Shared host registry has job/cancel,document/bucket/chunk/concept editing,versions,bindings,query/citation and suggestion review/export/publish descriptors. It fences identity overrides,undeclared methods,read-only writes,unavailable capabilities,disabled module fields,unapproved spaces and required expected_updated_at. Query supports explicit use_model=false and scope/version/document fields. Independent source is supplied by knowledgeRoot,not StaffDeck backend/database.',
    issues: [],
    remaining: 'Host REST descriptors/configuration do not prove external Knowledge Core implementation. Parser formats/PDF-DOCX extraction/OCR limits,ingestion completion,cancellation effect,actual optimistic conflict handling,snapshot immutability,version rollback,model-free retrieval,Wiki/link quality,suggestion generation and review-versus-external-publish behavior require exact service release/source and receipts. No external checkout,private config,KM/model/account call,upload,build/export or frontend execution. No claim that publish_discovery descriptor means publication enabled. Standard Compose defaults do not establish every custom local config.' },
];
const syntax = [];
for (const file of [execution, api, storage]) {
  const result = spawnSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: read(file), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); syntax.push({ file, parser: 'Python ast.parse stdin', execution: false, exit_code: 0 });
}
const result = spawnSync(process.execPath, ['--check', operations], { encoding: 'utf8' });
assert.equal(result.status, 0, result.stderr); syntax.push({ file: operations, parser: 'node --check', execution: false, exit_code: 0 });
for (const document of documents) {
  document.inputs = [...new Set([document.file, ...document.anchors.map(a => a.file)])].map(file => { const s = statSync(join(root, file)); return { file, size: s.size, mtime_ms: s.mtimeMs }; });
  document.whole_clause_pass = false;
}
const report = 'reviews/support-feature-docs-20261025.md';
const evidence = { status: 'TWO_FEATURE_DOCUMENTS_SOURCE_APPLICABILITY_REVIEWED', documents, syntax, behavior_runs_added: 0,
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1090);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 530);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 SOP And KM Feature Document Applicability\n\n' + documents.map(document => document.file + '\n\n' + document.supported + '\n\n' + document.remaining).join('\n\n') + '\n\nThree Python sources AST-parse and shared KM JS syntax-check only. No behavior execution added,production/doc change,external service/build/install or E04/E05 accounting.1090 run rows/531 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0;local exhaustion not proven.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-FEATURE-DOCS-20261025', status: evidence.status, report,
  owner_disposition: 'EXTERNAL_SERVICE_SEMANTICS_AND_EXECUTION_RECEIPTS_REMAIN_OPEN', whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-FEATURE-DOCS-20261025', report, production: [], behavior_runs_added: 0, runs: 1090, coordination: 531, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_feature_docs_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 SOP/KM feature docs source applicability reviewed:bounded v4 host contracts and standard KM gates;external KM internals/execution remain unaccepted.1090 runs/531 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ documents: documents.length, syntax: syntax.length, linked, runs: 1090, coordination: 531 }));
