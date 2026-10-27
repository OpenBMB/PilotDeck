import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 998); assert.equal(rows('coordination-requests.jsonl').length, 478);
const runs = ['a', 'b'].map(suffix => {
  const artifact = join(artifacts, 'r3300-ao-service-partial-finalize-20261025-' + suffix);
  const run = json(join(artifact, 'receipt.json')), types = json(join(artifact, 'focused-types-3810.json'));
  assert.equal(rows('runs.jsonl').some(row => row.run_id === run.run_id), false);
  assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.equal(types.diagnostics, suffix === 'a' ? 1 : 0);
  const manifest = json(join(artifact, 'candidate.json'));
  const currentDifferences = manifest.files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))));
  assert.deepEqual(currentDifferences, suffix === 'a' ? ['tests/nonfrontend-conformance/W5-ao-service-partial-finalize-20261025.spec.ts'] : []);
  return { ...run, receipt: join(artifact, 'receipt.json'), types, current_differences: currentDifferences, files: manifest.files };
});
assert.deepEqual(runs[0].files, runs[1].files);
const productionDelta = runs[0].files.filter(file => file.startsWith('src/')
  && !readFileSync(join(runs[0].cwd, file)).equals(readFileSync(join(runs[1].cwd, file))));
assert.deepEqual(productionDelta, []);
const report = 'reviews/ao-service-partial-finalize-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_SERVICE_NATIVE_PARTIAL_FINALIZE', runs,
  covered: 'Actual DiscoveryPlanService queue/finalize with native WorkCycleStore,DiscoveryPlanStore,DiscoveryStateStore. Cycle applying->applied commits and workspace disposal callback occurs before linked-plan index write. Controlled actual partial index write then original EIO rejects caller by identity. Cycle stays applied;plan cold read rejects;state pointer stays original;event count1. Fresh service retry refuses SyntaxError with exact damaged plan/cycle/state bytes+mtime and no extra cleanup;queue refuses INVALID_STATE. Explicit fixture index restoration permits plan archive/native state clear;repeated finalize is no-write/no extra cleanup.',
  prior_evidence: ['reviews/ao-native-partial-4500.md', 'reviews/ao-plan-service-repair-20261024.md', 'reviews/ao-service-cycle-ack-20261025.md'],
  finding_boundary: 'Extends existing direct-store partial-write and service prewrite-refusal evidence with concrete public/native cross-file ordering. No new unconditional defect ID or production repair. Queue/finalize metadata only;no Gateway RPC/AgentLoop/model/provider/business apply. Workspace disposal is a recorder,not physical release proof. State clear uses actual native method after explicit restoration;this is external fixture recovery,not automatic product repair.',
  remaining: 'Domain owner must define multi-file receipt/recovery and cleanup ordering policy. Applied cycle does not certify linked plan archived,state pointer cleared,physical workspace release or atomic persistence. Missing linked-plan acknowledgement AO30,stale finalization tokens,cross-process admission,native event loss and dead-owner recovery remain separate. No OS crash,power-loss,fsync or Windows execution.',
  fixture_history: 'a behavior1/1 but strict1/213:fixture passed undefined to string-only setActiveWorkCycleId. b uses supported clearActiveWorkCycleId,behavior1/1 strict0/213. Original a inputs/log/receipts retained;only b authoritative selected assertion,not two new coverage assertions.',
  production_delta: productionDelta, selected_run: runs[1].run_id, whole_clause_pass: false,
  local_exhaustion_proven: false, goal_status: 'active' };
for (const path of result.prior_evidence) assert.ok(existsSync(join(base, path)), path);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n'
  + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n'
  + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 AO Service Partial Linked-Plan Finalize\n\n' + [result.status,
  result.covered, result.finding_boundary, result.remaining, result.fixture_history,
  'Final b frozen' + runs[1].files.length + ' inputs current-equal,drift0. No production edit or whole-clause acceptance;Windows USER_EXCLUDED_NOT_TESTED.',
  '1000 runs/479 coordination/73 raw defects/531 subrequirements;goal ACTIVE;local exhaustion not proven.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), last = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, last, last + '\n' + runs.map(({ files, ...run }) => JSON.stringify({ ...run, review_report: report })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), queueLast = read(queue).trimEnd().split('\n').at(-1);
replace(queue, queueLast, queueLast + '\n' + JSON.stringify({ request_id: 'W5-AO-SERVICE-PARTIAL-FINALIZE-20261025',
  status: result.status, report, selected_receipt: runs[1].receipt, whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CALL/BOUNDARY', 'always-on/PERSIST/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/LIFE/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.ao_service_partial_finalize_20261025 = { report, receipt: runs[1].receipt, status: result.status,
    automatic_recovery: false, physical_release_tested: false, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO public service/native partial finalize selected-b1/1 strict0/213:cycle applied before failed partial linked-plan write,state pointer retained,fresh retry refuses;explicit fixture restoration allows archive/clear,no extra dispose/event.Original-a1/1 strict1 retained;no production edit.1000 runs/479 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1000, coordination: 479, linked, source_files: runs[1].files.length, selected_types: runs[1].types.diagnostics }));
