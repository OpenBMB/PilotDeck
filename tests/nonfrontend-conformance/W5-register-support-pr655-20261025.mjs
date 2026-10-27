import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(join(root, file), 'utf8');
const anchor = (file, needle) => { const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle)); assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const document = 'products/pilotdeck-staffdeck-sop/REVIEW-PR655-1016.zh-CN.md';
const state = 'src/sop/staffdeck/SopStateStore.ts', queue = 'ui/server/sop-continuations.mjs';
const parser = 'src/pilot/config/parseModulesConfig.ts', nesting = 'packages/sop-runtime/src/staffdeck_sop_core/nesting.py';
const sse = 'ui/server/routes/native-sop.mjs', runtimeTest = 'tests/sop/portable-sop-runtime.spec.ts';
const fixture = 'tests/sop/fixtures/host_conformance.json';
const cases = JSON.parse(read(fixture)); assert.equal(cases.length, 10); assert.equal(new Set(cases.map(row => row.id)).size, 10);
const mappings = [
  { claim: 'Rejected resume intent can be corrected;uncertain delivery replays original',
    anchors: [anchor(document, '| 恢复意图无法纠正'), anchor(state, 'status >= 400 && status < 500 && status !== 408'),
      anchor(state, 'await this.write({ ...current, resumeIntent: undefined })'),
      anchor('tests/sop/portable-sop-resume-recovery.spec.ts', 'for (const status of [409, 422, 408, 503, 0])'),
      anchor('tests/sop/portable-sop-resume-recovery.spec.ts', 'store = new SopStateStore(root, runtime)')],
    assessment: 'Source releases intent after definite typed HTTP4xx except408;network/408/5xx retain original. Existing test source recreates store before corrected-command/original-replay assertion. No fresh behavioral run or all runtime response classification acceptance.' },
  { claim: 'One long approval execution does not block unrelated queue delivery',
    anchors: [anchor(document, '| 审批续跑相互阻塞'), anchor(queue, 'const deliveries = new Map()'), anchor(queue, 'if (deliveries.has(row.key))'),
      anchor(queue, 'await Promise.race([run(current'), anchor(queue, 'await Promise.all(rows.map(async row =>'),
      anchor('ui/server/sop-continuations.test.mjs', "it('delivers later approvals while another session is still running"),
      anchor('ui/server/sop-continuations.test.mjs', "it('shares dispatch before acceptance")],
    assessment: 'Per-key delivery map shares in-flight dispatch;drain starts selected rows concurrently. Accepted callback persists accepted status before resolving delivery race. Test sources cover blocked execution before/after acceptance and repeated drain. Source review only;no physical long model or cross-process queue guarantee inferred.' },
  { claim: 'PilotDeck host rejects incompatible legacy/v2 profile',
    anchors: [anchor(document, '| 原生 host 接受不兼容配置'), anchor(parser, 'if (value.contract === "sop.lifecycle/v4"'),
      anchor(parser, 'hostAdapter === "pilotdeck" && (value.contract !== "sop.lifecycle/v3"'),
      anchor(parser, 'contract: "sop.lifecycle/v4", transport: "sop-http-v4"')],
    assessment: 'Historical v3 host compatibility gate remains. Current parser separately dispatches declared v4 before the v3 check,so the dated v3 statement cannot be read as the only supported current PilotDeck SOP contract.' },
  { claim: 'Self-loop subflow retry maps every child terminal to child start',
    anchors: [anchor(document, '| 子流程自身重试边损坏'), anchor(nesting, 'for e in incoming if e["source_node_id"] != placeholder'),
      anchor(nesting, '"next_node_id": child_start if e["next_node_id"]'),
      anchor('packages/sop-runtime/tests/test_nesting.py', 'def test_subflow_retry_edge_returns_from_each_terminal_to_child_start()'),
      anchor('packages/sop-runtime/tests/test_nesting.py', 'assert len(content["edges"]) == 4')],
    assessment: 'Expanded edge copies original attributes and maps outgoing self-loop targets to child start for every terminal. Test source checks two terminals,condition/priority preservation and valid graph. No fresh Python execution or all graph expansion acceptance.' },
  { claim: 'SSE reconnect closes even when cursor includes terminal event',
    anchors: [anchor(document, '| 生成终态续读挂起'), anchor(sse, "let after = Number(req.query.after_seq"),
      anchor(sse, "const events = await service.call('job_events'"),
      anchor(sse, "if (['completed', 'failed', 'cancelled', 'interrupted'].includes(job.status))"),
      anchor('ui/server/routes/native-sop.test.mjs', "it('ends an event replay when the reconnect cursor already includes the terminal event'")],
    assessment: 'Route samples job,reads/replays events after cursor,then ends on sampled terminal status even with empty suffix. State/event race may require another250ms poll;source alone is not fresh network/deployment observation. UI/server files were read only,not executed or changed.' },
  { claim: 'HTTP conformance uses repository-owned ten-case fixture',
    anchors: [anchor(document, '| HTTP 验收依赖缺失文件'), anchor(runtimeTest, 'const conformanceCases = JSON.parse(await readFile'),
      anchor(runtimeTest, '"tests/sop/fixtures/host_conformance.json"'),
      anchor(runtimeTest, 'for (const spec of conformanceCases)'),
      anchor('tests/sop/staffdeck-sop-gateway-http-e2e.spec.ts', 'const endpoint = process.env.STAFFDECK_SOP_E2E_ENDPOINT')],
    assessment: 'Fixture is valid JSON with ten unique IDs and current consumer is portable-sop-runtime.spec.ts. Separate staffdeck-sop-gateway-http-e2e.spec.ts is endpoint-gated and does not itself read this fixture. Historical combined1/1 claim needs original receipt to identify exact source/command;current source presence does not recreate that result.' },
];
const files = [...new Set([document, fixture, ...mappings.flatMap(row => row.anchors.map(item => item.file))])];
const inputs = files.map(file => { const stat = statSync(join(root, file)); return { file, size: stat.size, mtime_ms: stat.mtimeMs }; });
const report = 'reviews/support-pr655-source-applicability-20261025.md';
const evidence = { status: 'SIX_PR655_HISTORICAL_REPAIR_SOURCE_MAPPINGS', document, document_scope: 'Entire dated report read;only six repair descriptions traced into selected current production/test sources',
  mappings, inputs, fixture_cases: cases.map(row => row.id), behavior_runs_added: 0,
  historical_claims: 'Build120/120,Python41/41,managed2/2,UI/browser checks,four real-model deployment sessions/private evidence paths and CI claims remain original author assertions. No external/private artifact inspection,model/config/credential access,UI execution,build/install or deployment performed.',
  limits: 'Current source correspondence only,not independent rerun of historical repair or release acceptance. V3/v4 applicability and actual ten-case consumer are explicit. No new canonical defect,E04/E05 accounting,whole-clause pass or local-exhaustion claim.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = readFileSync(file, 'utf8').trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(readFileSync(join(base, 'runs.jsonl'), 'utf8').trimEnd().split('\n').length, 1094);
assert.equal(readFileSync(join(base, 'coordination-requests.jsonl'), 'utf8').trimEnd().split('\n').length, 536);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 PR655 Historical Source Applicability\n\n' + mappings.map(row => row.claim + '\n\n' + row.assessment).join('\n\n') + '\n\n' + evidence.historical_claims + '\n\n' + evidence.limits + '\n\n1094 runs/537 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0.\n');
append('coordination-requests.jsonl', { request_id: 'W5-SUPPORT-PR655-APPLICABILITY-20261025', status: evidence.status, report,
  behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-SUPPORT-PR655-APPLICABILITY-20261025', report, production: [], behavior_runs_added: 0, runs: 1094, coordination: 537, whole_clause_pass: false });
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_pr655_applicability_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 PR655 historical6 repairs mapped to current selected source;v4 exception and actual ten-case consumer explicit,no historical deployment promotion.1094 runs/537 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ mappings: mappings.length, inputs: inputs.length, fixture_cases: cases.length, linked, runs: 1094, coordination: 537 }));
