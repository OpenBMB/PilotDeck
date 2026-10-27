import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(join(cwd, p), 'utf8');
const rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows('docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl').length, 704);
assert.equal(rows('docs/plan/nonfrontend-conformance/W5/remediation/coordination-requests.jsonl').length, 204);
const product = 'products/pilotdeck-staffdeck-sop/';
function anchor(path, text) {
  const lines = read(path).split('\n'), line = lines.findIndex(l => l.includes(text)); assert.ok(line >= 0, path + ':' + text);
  return { path, line: line + 1, text };
}
const source = 'src/sop/staffdeck/SopAgentLoop.ts';
const evidence = [
  { file: 'products/_example/README.md', status: 'SOURCE_ISSUE_AND_EXPLICIT_PRECONDITIONS', anchors: [
    anchor('products/_example/README.md', 'ln -s $(pwd)/products/customer-a/plugins/example-compliance'),
    anchor('products/_example/README.md', '待 BrandConfig'), anchor('package.json', '"server":')],
    supported: 'Template copy, plugin symlink and server script are concrete operations; brand contribution is explicitly future/conditional, not claimed active.',
    issues: ['Unquoted $(pwd) undergoes shell word splitting for a checkout path with spaces. The displayed ln command can receive extra operands.',
      'The global plugin parent directory must already exist for ln; the shown sequence does not create it. Existing destination handling is also a caller precondition.'],
    remaining: 'No shell command or actual global installation executed; PluginLoader command/hook evidence remains the distinct3950 named receipt. No doc/config edit.' },
  { file: product + 'README.md', status: 'CURRENT_ENTRY_LINKS_AND_HISTORICAL_LIMIT_SUPPORTED', anchors: [
    anchor(product + 'README.md', 'sop.lifecycle/v4'), anchor(product + 'README.md', '不能代替目标环境验收'),
    anchor('src/pilot/config/parseModulesConfig.ts', 'value.contract === "sop.lifecycle/v4"')],
    supported: 'Current entry selects SOP v4 and independent KM; all local Markdown links resolve. Historical source/decoupled acceptance is explicitly not target-environment acceptance.',
    issues: [], remaining: 'Link existence and parser branch do not prove full deployment, KM behavior or target-environment acceptance.' },
  { file: product + 'NODE_SESSION_USAGE.zh-CN.md', status: 'LEGACY_OWNER_RULES_REQUIRE_EXPLICIT_SCOPE', anchors: [
    anchor(product + 'NODE_SESSION_USAGE.zh-CN.md', '远程 SOP owner 的'), anchor(product + 'NODE_SESSION_USAGE.zh-CN.md', '模型选择只由本地定义提供'),
    anchor(product + 'NODE_SESSION_USAGE.zh-CN.md', '恢复是两步操作'), anchor(source, 'if (runtimeOwned) {'),
    anchor(source, 'const mode = step.node.contextMode;'), anchor(source, 'const node = runtimeOwned ? step.node'),
    anchor(source, 'Boolean(this.stateStore.runtime)'), anchor('ui/server/routes/sop.js', 'router.use(createNativeSopRouter());'),
    anchor('ui/server/routes/native-sop.mjs', 'void queue.drain().catch(() => {});')],
    supported: 'Legacy remote-owner context priority is step.contextMode then matching local node then module/default. Legacy node model comes from saved local definition; the legacy resume route only forwards resumeSop.',
    issues: ['Unqualified priority/model statements omit native runtime-owned behavior: mode and model are taken from step.node; step.contextMode does not lead that branch.',
      'Unqualified two-step resume/FAQ omits pilotdeck host automatic Web continuation. Native router is mounted first and activates by hostAdapter. This is a documentation applicability gap, not evidence of a broken native resume.'],
    remaining: 'No whole node-session lifecycle/model-policy acceptance; existing named SOP cases are not rerun. v4 has its own host path and rejects contextMode config; do not extend these v3/legacy statements to v4.' },
  { file: product + 'NATIVE-SOP.md', status: 'SUPPORTED_V3_COMPATIBILITY_WITH_RUNTIME_LIMITS', anchors: [
    anchor(product + 'NATIVE-SOP.md', 'contract: sop.lifecycle/v3'), anchor(product + 'NATIVE-SOP.md', 'automatically submits continuation'),
    anchor('src/pilot/config/parseModulesConfig.ts', 'The pilotdeck host requires sop.lifecycle/v3 with sop-http-v3.'),
    anchor('scripts/start-native-sop.mjs', "['run', 'build:web']"), anchor('ui/server/routes/native-sop.mjs', 'continuationRunId: row.runId'),
    anchor('ui/server/sop-continuations.mjs', "value.status = 'accepted'"), anchor('package.json', '"start:sop":')],
    supported: 'v3 pilotdeck-host/localRuntime remains an explicit parser branch alongside v4. start:sop delegates to profile-bound build and supervisor. Native resume/outbox source supports persisted intent, automatic continuation and accepted-run lookup.',
    issues: [], remaining: 'Source compatibility does not prove fresh installs, network dependency availability, process cleanup, real knowledge queries or physical crash durability. Reuse existing local managed/runtime receipts separately; no build/start/deploy/model call here.' },
  { file: product + 'G5_REPRO_RESULT_REPORT_20260923.zh.md', status: 'SELECTED_VERSIONED_HISTORICAL_FACTS_MATCH', anchors: [
    anchor(product + 'G5_REPRO_RESULT_REPORT_20260923.zh.md', 'WITHHELD'),
    anchor(product + 'G5_REPRO_RESULT_REPORT_20260923.zh.md', 'service=[]'),
    anchor(product + 'G5_REPRO_RESULT_REPORT_20260923.zh.md', 'controlled/mock')],
    supported: 'Selected versioned failure/success/native summaries agree on awaiting_user failure, read_file success, changed-path handoff/reload/human duplicate replay/completion, and separate native changed/no-change paths. Report withholds full/domain acceptance and separates controlled transports, route-only and native evidence.',
    issues: [], remaining: 'Selected summaries establish internal claim consistency, not independent real-provider execution or historical refs/current build equivalence. Original external /tmp/log/database claims and complete raw traces remain separately unverified; no external runner executed.' },
];
const entry = read(product + 'README.md');
const links = [...entry.matchAll(/\]\(([^)]+)\)/g)].map(m => m[1]).filter(p => !p.includes('://'));
for (const link of links) assert.ok(existsSync(resolve(cwd, dirname(product + 'README.md'), link)), link);
evidence[1].local_links_verified = links;
const prefix = product + 'evidence/';
const failurePath = prefix + 'g5-natural-input-failure-20260923.summary.json';
const successPath = prefix + 'g5-natural-input-success-20260923.summary.json';
const nativePath = prefix + 'g5-staffdeck-native-entry-status-20260923.json';
const failure = JSON.parse(read(failurePath)), success = JSON.parse(read(successPath)), native = JSON.parse(read(nativePath));
assert.equal(failure.status, 'failed'); assert.equal(failure.latestStatus.state.status, 'awaiting_user');
assert.equal(failure.latestStatus.state.active_step_id, 'build_plan');
assert.equal(success.status, 'passed'); assert.deepEqual(success.firstBusinessTool, { toolName: 'read_file', ok: true });
assert.deepEqual(success.selectedState.nodeTransitions, ['build_plan', 'confirm_scope', 'finalize_plan']);
assert.equal(success.terminal.status, 'completed'); assert.equal(success.handoff.reloadedSameWaitId, true);
assert.equal(success.approval.accepted, true); assert.equal(success.approval.duplicateReplay, true); assert.equal(success.approval.source, 'human');
assert.equal(native.status, 'pass'); assert.equal(native.result.executionEngine, 'harness_v3');
assert.equal(native.result.publishedDefinition, 'skill_preset_project_001/project_delivery_plan@1.0.1');
assert.equal(native.result.formalScopeChangedPath, 'n1_collect -> build_plan -> confirm_scope -> finalize_plan');
assert.equal(native.result.formalNoChangePath, 'n1_collect -> build_plan -> finalize_plan');
assert.equal(native.result.initialStatus, 'handoff'); assert.equal(native.result.resumeStatus, 'completed');
assert.equal(native.result.runtimeErrorCode, null);
evidence[4].selected_summary_sources = [failurePath, successPath, nativePath];
const report = 'reviews/support-doc-semantics-4460.md', structured = 'reviews/support-doc-semantics-4460.jsonl';
for (const row of evidence) {
  row.id = 'W5-4460-' + row.file; row.whole_clause_pass = false;
  row.inputs = [...new Set([row.file, ...row.anchors.map(a => a.path), ...(row.selected_summary_sources ?? [])])].map(path => {
    const stat = statSync(join(cwd, path)); return { path, bytes: stat.size, mtime_ms: stat.mtimeMs };
  });
}
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), evidence.map(JSON.stringify).join('\n'));
add(join(base, report), '# W5 Support Document Semantics4460\n\nFive exact Markdown files received source/claim review; this is not a behavior run or E04/E05 accounting. Example symlink has an unquoted checkout-path expansion and unstated parent-directory precondition. NODE_SESSION_USAGE documents legacy owner priority/model/two-step resume but needs explicit scope: native runtime-owned nodes and native Web automatic continuation differ. No production or documentation repair is authorized here.\n\nCurrent README local links resolve; v4 entry does not invalidate the separately supported v3 native sample. Native startup/outbox source provides bounded compatibility evidence only. Three selected versioned G5 summaries match named historical claims; full/domain acceptance stays WITHHELD. External temporary artifacts, independent historical execution and current build equivalence are not established. Other document/embedded-language rows remain local source work where not specifically covered.\n\n704 unique W5 runs/379 selected names/69 W6 groups/205 queue/531 subrequirements/177 detailed parents/provider10 unchanged. No new behavior run, external call, cross-chat message, production edit, parent acceptance or local-exhaustion claim. Goal ACTIVE; Windows USER_EXCLUDED_NOT_TESTED.\n');
const coverage = '4460 five concrete support documents: shell example preconditions, legacy/native SOP context-model-resume applicability, live v3/v4 parser separation, current entry local links and selected G5 versioned-summary consistency.';
const remaining = 'Example shell and NODE_SESSION_USAGE scope findings await owner; other historical/embedded-language semantic rows not covered remain local source work. External historical execution and current deployment acceptance unproven. No full support/SOP acceptance.';
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of readFileSync(join(base, file), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (parent !== 'support-product/CODE') continue;
  row.support_doc_semantics_4460 = { report, structured, coverage, remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: 'W5-4460-SUPPORT-DOC-SEMANTICS', owner: 'W4;support/SOP documentation owner', status: 'SOURCE_ISSUES_AND_BOUNDED_HISTORICAL_CONSISTENCY', report, request: coverage + ' ' + remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-4460-SUPPORT-DOC-SEMANTICS', production: [], new_runs: [], w5_runs: 704, queue_rows: 205, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = readFileSync(file, 'utf8').split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4460:five support documents source-reviewed;example shell preconditions and legacy/native NODE_SESSION_USAGE scope gaps registered. v3 native sample supported alongside v4;selected G5 summaries internally consistent,not independent historical execution.704 runs/379 names/69 W6 groups/205 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ files: evidence.length, local_links: links.length, runs: 704, queue: 205, goal: 'ACTIVE' }));
