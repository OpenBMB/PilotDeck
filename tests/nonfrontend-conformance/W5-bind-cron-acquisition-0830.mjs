import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse);
const first = runs.find(row => row.run_id === 'W5-0503-cron-acquisition-a'); assert.equal(first.exit_code, 1);
const final = runs.find(row => row.run_id === 'W5-0503-cron-acquisition-c'); assert.equal(final.exit_code, 0); assert.equal(final.passing.length, 4); assert.deepEqual(final.drift, []);
const regression = runs.find(row => row.run_id === 'W5-0503-local-cl'); assert.equal(regression.exit_code, 0); assert.equal(regression.passing.length, 5);
const assertions = final.passing.map(line => line.replace(/^ok \d+ - /, ''));
assert.ok(first.failing.some(line => line.endsWith(assertions[0])));
const evidence = { id: 'W5-0830-cron-acquisition', defect_id: 'W5-CR-05', status: 'FIXED_PENDING_REVIEW',
  assertions, clauses: ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  source: ['src/cron/runtime/CronManager.ts'], test: 'tests/nonfrontend-conformance/W5-cron-acquisition-0830.spec.ts',
  first_red: first.run_id, first_red_assertions: [assertions[0]], fixture_failure_preserved: assertions[1],
  run_id: final.run_id, artifact: final.artifact, candidate: final.candidate, regression_run_id: regression.run_id,
  covered: 'Original registration Error retained; registration retry and runtime activation use original acquired owner. Concurrent callers await the same attempt and receive the original rejection. Query-before-start activates on later start. Early activation read failure retries without reacquisition/re-registration. Stop awaits admitted registration success/refusal, preserves original refusal for caller and prevents late activation.',
  remaining: 'Same-process native file storage and injected provider/read barriers, empty task stores and fake Gateway. No arbitrary provider rollback/disposal, real task timer scheduling, cross-process, full manager stop aggregation or arbitrary startup phase failure claim. Initial second first-red test hit a TypeError from reading undefined.message; not counted as an additional valid named first red.',
  report: 'reviews/cron-acquisition-repair-0830.md', whole_clause_pass: false, independent_review: 'W4 pending' };
const defect = { id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status,
  summary: 'Cron manager publishes original runtime before project registration settles and skips failed registration/activation on reentry.',
  owner: 'W5', source: evidence.source, test: evidence.test, assertions: evidence.first_red_assertions,
  first_red: first.run_id, artifact: first.artifact, repair_evidence: evidence, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
for (const [path, row] of [[base + '/defects.jsonl', defect], [base + '/changes.jsonl', { id: 'W5-0830-cron-acquisition-repair', owner: 'W5', production: evidence.source, evidence, authorization: 'User07:34 reaffirmed R4 all new defects repair authority' }],
  [base + '/coordination-requests.jsonl', { id: 'W5-W4-0830-cron-acquisition-review', from: 'W5', to: 'W4', status: 'READY_FOR_REVIEW', report: evidence.report, evidence }]]) {
  const old = read(path); assert.ok(!old.map(JSON.parse).some(value => value.id === row.id)); update(path, old.at(-1), old.at(-1) + '\n' + JSON.stringify(row));
}
const ledger = base + '/reviews/cron-acquisition-0830.jsonl';
patches.set(ledger, ['@@\n+' + JSON.stringify(evidence)]);
for (const line of read(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); if (!evidence.clauses.includes(row.subrequirement_id)) continue;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  row.cron_acquisition_0830 = { evidence, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  path === ledger ? '*** Add File: ' + cwd + '/' + path + '\n+' + JSON.stringify(evidence) : '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
