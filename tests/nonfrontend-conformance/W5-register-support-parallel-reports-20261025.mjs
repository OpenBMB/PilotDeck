import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation'), p = 'products/pilotdeck-staffdeck-sop/';
const read = file => readFileSync(join(root, file), 'utf8');
const rows = name => read('docs/plan/nonfrontend-conformance/W5/remediation/' + name).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1039); assert.equal(rows('coordination-requests.jsonl').length, 503);
const anchor = (file, needle) => { const lines = read(file).split('\n'), index = lines.findIndex(line => line.includes(needle));
  assert.ok(index >= 0, file + ':' + needle); return { file, line: index + 1, text: lines[index].trim() }; };
const replay = p + 'conformance/run-e2e01-native-pilotdeck-b0-gateway-session-replay.mjs';
const model = p + 'conformance/run-model-request-b0-differential.mjs', tool = p + 'conformance/run-tool-runtime-b0-differential.mjs';
const smoke = p + 'scripts/run-real-model-smoke.mjs', preflight = p + 'scripts/gateway-compact-preflight.mjs';
const documents = [
  { file: p + 'PARALLEL_CONTEXT_REPORT.md', status: 'DECLARED_CONTEXT_SCOPE_AND_CURRENT_REPLAY_SWITCHES_SEPARATED',
    anchors: [anchor(p + 'PARALLEL_CONTEXT_REPORT.md', 'not by itself'),
      anchor(p + 'PARALLEL_CONTEXT_REPORT.md', 'The strict comparator remains'),
      anchor('src/tool/builtin/agent.ts', 'const childCanDelegate = childDepth < maxSubagentDepth'),
      anchor('tests/tool/registry/tool-capability-policy.spec.ts', 'except nested agent launch'),
      anchor('src/tool/execution-world/NodeSandboxPort.ts', 'request.policy.mode === "danger-full-access"'),
      anchor(replay, 'process.env.PILOTDECK_E2E_POST_COMPACTION_REPLAY === "1"'),
      anchor(replay, 'Full post-compaction canonical request parity (system prompt, tools, cache plan)'),
      anchor(replay, 'injected post-compaction request mismatch'),
      anchor(replay, 'B0 post-compaction Gateway canonical request differs')],
    supported: 'Report distinguishes declared Context/Compaction evidence from G0-G5 signoff and retains independent stream/provider blockers. Agent description derives child depth versus max depth;default1 removes nested launch wording,larger cap permits within depth. Native full-access sandbox returns original command/cwd/env. Replay compares normalized entire post-compaction request via deep equality and has message-mismatch injection.',
    issues: ['Post-compaction Gateway comparison requires explicit PILOTDECK_E2E_POST_COMPACTION_REPLAY=1;default execution returns NOT_RUN. Top-level report notCovered unconditionally includes full post-compaction request parity even when optional branch executes. Consumers must inspect branch result,not infer closure from top-level status or stale notCovered text.'],
    remaining: 'Private /tmp trace,2/2 historical owner composition,baseline build/source identity,sentinel environment equality and declared full Context/Compaction closure are not independently verified here. No compaction/replay/child process/provider execution;source-only.' },
  { file: p + 'PARALLEL_PROTOCOL_REPORT.md', status: 'DETERMINISTIC_PROTOCOL_ASSERTION_SCOPE_AND_BASELINE_DEPENDENCY_RETAINED',
    anchors: [anchor(p + 'PARALLEL_PROTOCOL_REPORT.md', 'not an owner-parity or whole-program'),
      anchor(model, 'const protocols = ["openai", "openai-responses", "anthropic", "google"]'),
      anchor(model, 'altered.body.tools.reverse()'),
      anchor(tool, 'const cases = ['), anchor(tool, 'altered.result.error.code = "permission_required"'),
      anchor('tests/composition/external-sidecar-sop-session-e2e.spec.ts', 'rpcStateAfter?.state.successful_tool_names'),
      anchor('tests/composition/external-sidecar-sop-session-e2e.spec.ts', 'Successful module response contains failure fields.'),
      anchor('tests/composition/external-sidecar-sop-session-e2e.spec.ts', 'journalAfter.state?.awaiting_input_json'),
      anchor('tests/composition/unknown-agent-loop-conformance.spec.ts', 'unknown AgentLoop identity mismatch')],
    supported: 'Named current test bodies retain arbitrary TCP AgentLoop identity/capability guards,plain/Knowledge-only/SOP-only paths and representative contradictory Knowledge response after durable SOP state. Assertions retain active status/no wait,journal awaiting fields,successful read_skill/remote_lookup names and normalized error in following canonical model request. Differential scripts compare4 configured protocol request surfaces and5 ToolRuntime outcomes with deliberate mutation sensitivity checks.',
    issues: ['Differentials load built dist from supplied candidate/B0 roots(default B0 is historical /tmp directory),not immutable baseline material in this report. They are finite deterministic comparisons,not actual4-provider network calls or exhaustive protocol/version/error validation. Existing named test bodies are source correspondence,not a current focused execution receipt.'],
    remaining: 'Historical listed commits/build/focused exit0 and B0 execution require exact original captures. Full owner parity,all seven-slot errors through persistent SOP and current dependency graph remain outside this source review. No build,suite,HTTP/QQ or external owner execution.' },
  { file: p + 'PARALLEL_DEPLOY_REPORT.md', status: 'HISTORICAL_PREPARATION_EMBEDDED_LANGUAGE_AND_CURRENT_EVENT_NAME_REVIEWED',
    anchors: [anchor(p + 'PARALLEL_DEPLOY_REPORT.md', '不是当前 G4/G5'),
      anchor(p + 'PARALLEL_DEPLOY_REPORT.md', 'agent_status/event=compact_completed/detail.status=compacted'),
      anchor(smoke, 'event.event === "manual_compaction"'), anchor(smoke, 'compactStatus?.detail?.outcome, "compacted"'),
      anchor(smoke, 'entry.boundary.compactMetadata.summaryGenerated === true'),
      anchor(preflight, 'entry.turnId === turnId'),
      anchor(p + 'scripts/export-composition.mjs', 'provider.url !== "${PILOTDECK_REAL_MODEL_BASE_URL}"'),
      anchor(p + 'scripts/run-local-e2e.sh', 'STAFFDECK_SOP_RUNTIME_CONTEXT'),
      anchor(p + 'profiles/native-five-staffdeck.yaml', 'agentLoop: { enabled: true, provider: pilotdeck }')],
    supported: 'Report explicitly labels preparation/historical G4/G5 status and defers current authority. Profile retains five native owners with external Knowledge/SOP;exporter handles explicit StaffDeck root and materializes provider URL from env. Local runners accept runtime-context override. Real runner requires configured home/endpoint/base and checks actual capability success plus same-turn durable compact boundary;preflight separately checks old turns do not match.',
    issues: ['Preparation item3 names agent_status/event=compact_completed/detail.status=compacted,but current runner and later same-document verification paragraph use manual_compaction/detail.outcome=compacted. Historical prose cannot define current event contract.',
      'Embedded Python constructs base64 content from a bytes literal containing doubled backslashes before n,so imported fixture contains literal backslash-n sequences rather than Markdown newlines. This remains content-bearing but differs from ordinary multiline Markdown;no import/query executed.',
      'Embedded trap attempts kill on stored PIDs without wait/join;source syntax is not proof of physical process cleanup. Commands install dependencies,start services,create/import Knowledge data and use private provider config,so they remain unexecuted.'],
    remaining: 'Historical7/7/6/6,export/Compose config,real Gateway preflight and later archived G4/G5 results remain unverified by syntax/source review. No private configuration,credentials,external /tmp evidence,account effects,service/model/deploy/build/install or E04/E05 accounting.' },
];
const syntax = [];
for (const file of [replay, model, tool, smoke, preflight]) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); syntax.push({ file, parser: 'node --check', exit_code: 0, execution: false });
}
for (const item of documents) {
  let block = 0;
  for (const match of read(item.file).matchAll(/```(?:bash|sh)\n([\s\S]*?)```/g)) {
    block++; const result = spawnSync('/bin/bash', ['-n'], { input: match[1], encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr); syntax.push({ file: item.file, block, parser: 'bash -n stdin', exit_code: 0, execution: false });
    const python = /python3 - <<'PY'\n([\s\S]*?)\nPY/.exec(match[1]);
    if (python) {
      const parsed = spawnSync('python3', ['-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: python[1], encoding: 'utf8' });
      assert.equal(parsed.status, 0, parsed.stderr); syntax.push({ file: item.file, block, parser: 'Python ast.parse stdin', exit_code: 0, execution: false });
      assert.ok(python[1].includes('policy\\\\n\\\\nOwner'));
    }
  }
  item.inputs = [...new Set([item.file, ...item.anchors.map(a => a.file)])].map(file => {
    const s = statSync(join(root, file)); return { file, size: s.size, mtime_ms: s.mtimeMs };
  }); item.whole_clause_pass = false;
}
const report = 'reviews/support-parallel-reports-20261025.md';
const result = { status: 'THREE_PARALLEL_REPORT_SOURCE_AND_EMBEDDED_LANGUAGE_SEMANTICS_REVIEWED', documents, syntax,
  behavior_runs_added: 0, ledger: { runs: 1039, coordination: 504, defects: 73, subrequirements: 531 },
  whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active', windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Parallel Report Source Semantics\n\nThree original support documents reviewed,adding0 behavior runs. Context report has declared-case scope;current agent depth wording and strict full-request comparator exist,but post-compaction replay requires opt-in and top-level notCovered retains an unconditional stale exclusion. Private historical closure remains separate.\n\nProtocol report finite4-provider request/5-tool outcome sensitivity scripts and representative contradictory Knowledge-to-SOP guards correspond to current source/test bodies. Built candidate/B0 paths are external inputs;no baseline/provider/parity execution adopted.\n\nDeployment preparation is explicitly historical. Item3 compact_completed/status naming differs from current runner manual_compaction/outcome and later same-document verification. Embedded Python imports literal backslash-n fixture content;trap signals PIDs without waiting. Source supports configured native/external selection and same-turn durable compaction checks only.\n\nFive JS files parse;embedded bash blocks and Python heredoc parse without executing commands. No historical suite/build/export/Compose/service/provider/channel/account action,private evidence or credential access,production/document edit,E04/E05 recount or whole-parent acceptance.1039 runs/504 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n');
const queue = join(base, 'coordination-requests.jsonl'), last = readFileSync(queue, 'utf8').trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-SUPPORT-PARALLEL-REPORTS-20261025', report,
  status: result.status, owner_disposition: 'HISTORICAL_RECEIPTS_AND_CURRENT_REPORT_SEMANTICS_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_parallel_reports_20261025 = { report, behavior_runs_added: 0, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 Support three parallel reports source-reviewed:opt-in replay/stale exclusion,finite protocol comparator bounds,current compact event and embedded literal-newline/trap semantics retained;syntax-only,no behavior count.1039 runs/504 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1039, coordination: 504, documents: documents.length, syntax: syntax.length, linked }));
