import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse);
const first = runs.find(row => row.run_id === 'W5-0503-scheduler-tick-a'); assert.equal(first.exit_code, 1); assert.equal(first.failing.length, 2);
const final = runs.find(row => row.run_id === 'W5-0503-scheduler-tick-c'); assert.equal(final.exit_code, 0); assert.equal(final.passing.length, 4); assert.deepEqual(final.drift, []);
const regression = runs.find(row => row.run_id === 'W5-0503-local-cm'); assert.equal(regression.exit_code, 0); assert.equal(regression.passing.length, 8);
const assertions = final.passing.map(line => line.replace(/^ok \d+ - /, '')); for (const name of assertions.slice(0, 2)) assert.ok(first.failing.some(line => line.endsWith(name)));
const evidence = { id: 'W5-0835-scheduler-tick', defect_id: 'W5-AO-13', status: 'FIXED_PENDING_REVIEW', assertions,
  clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/DiscoveryScheduler.ts'], test: 'tests/nonfrontend-conformance/W5-scheduler-tick-0835.spec.ts',
  first_red: first.run_id, first_red_assertions: assertions.slice(0, 2), run_id: final.run_id, artifact: final.artifact,
  candidate: final.candidate, regression_run_id: regression.run_id, report: 'reviews/scheduler-tick-repair-0835.md',
  covered: 'Original manual fire success/refusal drains before cached stop resolves and lock disappears; pending native state reads refuse late fire. Concurrent manual tick set drains every promise, original read Error identity preserved; stop after locked markFireStarted retains committed count but no fire dispatch and always releases lock. Timer uses same tracked entry; existing real timer, startup watcher and manager guards regressions8/8.',
  remaining: 'Native state/lock files plus injected fire/read/write barriers, no physical provider/Gateway cancellation, forced deadline, transaction rollback, watcher callback drain or full public-runtime manual API claim. In-progress state mutation may have committed budget count before stop. Whole clauses/current complete closure false.',
  whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const defect = { id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status,
  summary: 'Always-On scheduler stop does not drain manual ticks and pending read resumes into fire after stop.', owner: 'W5', source: evidence.source,
  test: evidence.test, assertions: evidence.first_red_assertions, first_red: first.run_id, artifact: first.artifact, repair_evidence: evidence, independent_review: 'W4 pending' };
for (const [path, row] of [[base + '/defects.jsonl', defect], [base + '/changes.jsonl', { id: 'W5-0835-scheduler-tick-repair', owner: 'W5', production: evidence.source, evidence, authorization: 'User07:34 reaffirmed R4 all new defects repair authority' }],
  [base + '/coordination-requests.jsonl', { id: 'W5-W4-0835-scheduler-tick-review', from: 'W5', to: 'W4', status: 'READY_FOR_REVIEW', report: evidence.report, evidence }]]) {
  const old = read(path); assert.ok(!old.map(JSON.parse).some(value => value.id === row.id)); update(path, old.at(-1), old.at(-1) + '\n' + JSON.stringify(row));
}
const ledger = base + '/reviews/scheduler-tick-0835.jsonl'; patches.set(ledger, []);
for (const line of read(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); if (!evidence.clauses.includes(row.subrequirement_id)) continue;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  row.scheduler_tick_0835 = { evidence, original_remaining_preserved: row.remaining, whole_clause_pass: false }; update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  path === ledger ? '*** Add File: ' + cwd + '/' + path + '\n+' + JSON.stringify(evidence) : '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
