import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const base = join(process.cwd(), 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-independent-20261024';
const read = path => readFileSync(path, 'utf8');
const agentStatus = JSON.parse(read(join(root, 'agent/agent-session-identity-1645-independent-wrapper-status.json')));
const nativeStatus = JSON.parse(read(join(root, 'native/wrapper-status.json')));
const agentLog = read(join(root, 'agent/agent-session-identity-1645-independent-wrapper-recheck.log'));
const nativeLog = read(join(root, 'native/knowledge-callers-20261024-native-independent.log'));
assert.deepEqual(agentStatus, { nodeExit: 0, wrapperExit: 0, nodeStarted: true });
assert.deepEqual(nativeStatus, { nodeExit: 0, wrapperExit: 0, nodeStarted: true });
for (const [log, tests, pass] of [[agentLog, 1, 1], [nativeLog, 2, 2]]) {
  assert.match(log, new RegExp(`# tests ${tests}`)); assert.match(log, new RegExp(`# pass ${pass}`));
  assert.match(log, /# fail 0/); assert.match(log, /# cancelled 0/); assert.match(log, /# skipped 0/);
}
const id = 'W5-W6-1645-NATIVE-INDEPENDENT-20261024';
const entry = { request_id: id, status: 'BOUNDED_INDEPENDENT_REVIEW_COMPLETE_WHOLE_U02_OPEN',
  report: 'reviews/w6-independent-1645-native-20261024.md',
  agent: { candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/agent-session-identity-1645-independent/PilotDeck', source_files: 772, tests: 1, pass: 1, exit: 0,
    actual_port_capture: true, actual_instanceId_comparison: true, clone_reference_distinct: true, prior31_rerun: false },
  native: { candidate: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/knowledge-callers-20261024-native-independent/PilotDeck', source_files: 865, tests: 2, pass: 2, exit: 0,
    actual_file_run_registry: true, gated_startup_drain: true, wrapper_exit_observed: true },
  original_trace_events: [237,239,241,248,250,253,256],
  causal_boundary: 'Startup recovery promise is retained and Gateway disposal waits for actual FileRunRegistry gated recovery',
  physical_syscall_overlap: 'NOT_REPRODUCED', whole_clause_pass: false, parent_acceptance: 0,
  w6_writes: 0, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
function add(path, content) { patch += `*** Add File: ${path}\n` + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) {
  const previous = read(path).trimEnd().split('\n').at(-1);
  assert.ok(!read(path).includes('"' + id + '"'));
  patch += `*** Update File: ${path}\n@@\n-${previous}\n+${previous}\n` + rows.map(row => '+' + JSON.stringify(row)).join('\n') + '\n';
}
add(join(base, 'reviews/w6-independent-1645-native-20261024.json'), JSON.stringify(entry, null, 2));
append(join(base, 'coordination-requests.jsonl'), [entry]);
append(join(base, 'runs.jsonl'), [{ run_id: id, command: ['zsh wrapper agent', 'zsh wrapper native'], exit_code: 0,
  counts: { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 }, source_closures: { agent: 772, native: 865 },
  artifacts: [join(root, 'agent/agent-session-identity-1645-independent-wrapper-recheck.log'), join(root, 'native/knowledge-callers-20261024-native-independent.log')],
  classification: 'W5_BOUNDED_INDEPENDENT_REVIEW', whole_clause_pass: false,
  review_report: 'reviews/w6-independent-1645-native-20261024.md' }]);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  patch += `*** Update File: ${path}\n@@\n-${first}\n+${first}\n+\n+2026-10-24 W6 independent 1645/native review: AgentSession1/1 from actual Port records and native FileRunRegistry startup2/2, wrappers+Node exit0, single runner, prior31 untouched. Bounded startup-drain causality only; R03-13 physical syscall overlap events237/239/241/248/250/253/256 not reproduced, whole W4-U02 remains open.\n`;
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
