import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-service-cycle-ack-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const report = 'reviews/ao-service-cycle-ack-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_NATIVE_CYCLE_ACK_REFUSAL', receipt, run, types,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY'],
  covered: 'Three named actual service paths queue/archive/finalize each resolve original native cycle first. At original WorkCycleStore.updateStatus boundary fixture removes target through native writeIndex,then delegates original updateStatus;native reread returns undefined,not a substituted missing acknowledgement. Each service rejects exact RESULT_UNKNOWN message and leaves target absent,linked plan completed with exact original bytes/mtime,clears0. Queue emits0/disposes0;archive emits0/disposes1;finalize retains only original queue event and disposes1. Restoring original method,explicit retry rejects NOT_FOUND without recreating target,new event,additional cleanup or cycle index byte/mtime change.',
  remaining: 'Controlled in-process removal interleaving,not independent-process storage serialization or a new cross-operation ordering policy. Original archive/finalize disposal happens before native missing-record acknowledgement is inspected,so these refusals do not prove physical workspace preservation or rollback. Borrowed cleanup/event sinks record only;no real Gateway/apply/workspace removal or state file clear. Distinct from AO30 missing linked-plan acknowledgement,which remains contract pending. This finite three-branch guard proof does not certify all persistence errors,transition CAS,watermark/event receipts or full lifecycle/schema acceptance.',
  reuse: 'Prior1240 native apply claim disappearance and AO30 linked-plan disappearance exercise different owners/records. Earlier service tests cover initial absent cycle and plan-write refusal;new assertions remove original cycle between service lookup and actual native status mutation. No rerun of those older assertions.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Native Cycle Acknowledgements

AUTHOR_EXECUTED_BOUNDED_NATIVE_CYCLE_ACK_REFUSAL3/3 exit0,${manifest.files.length} frozen inputs drift0,current sole-root strict0/212. Receipt:${receipt}.

${result.covered}

${result.remaining}

${result.reuse}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 896); assert.equal(rows('coordination-requests.jsonl').length, 393);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-SERVICE-CYCLE-ACK-20261025', report, receipt,
  status: result.status, counts: run.counts, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_service_cycle_ack_20261025, undefined); links++;
  row.ao_service_cycle_ack_20261025 = { report, receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native cycle acknowledgement checkpoint:queue/archive/finalize original disappearing-cycle guards3/3,strict0/212,drift0;exact RESULT_UNKNOWN then NOT_FOUND,no linked-plan/state clear,pre-ack disposal boundary retained.897 runs/394 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
