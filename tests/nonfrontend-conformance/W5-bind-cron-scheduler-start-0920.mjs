import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse);
const first = runs.find(row => row.run_id === 'W5-0503-cron-scheduler-start-a'); assert.equal(first.exit_code, 1); assert.equal(first.failing.length, 2);
const final = runs.find(row => row.run_id === 'W5-0503-cron-scheduler-start-c'); assert.equal(final.exit_code, 0); assert.equal(final.passing.length, 3); assert.deepEqual(final.drift, []);
const assertions = final.passing.map(line => line.replace(/^ok \d+ - /, '')); for (const name of assertions.slice(0, 2)) assert.ok(first.failing.some(line => line.endsWith(name)));
const evidence = { id: 'W5-0920-cron-scheduler-start', defect_id: 'W5-CR-07', status: 'FIXED_PENDING_REVIEW', assertions,
  clauses: ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'], source: ['src/cron/runtime/CronScheduler.ts'],
  test: 'tests/nonfrontend-conformance/W5-cron-scheduler-start-0915.spec.ts', first_red: first.run_id, first_red_assertions: assertions.slice(0, 2),
  run_id: final.run_id, artifact: final.artifact, candidate: final.candidate,
  regression_run_ids: ['W5-0503-cron-acquisition-e', 'W5-0503-cron-manager-stop-f', 'W5-0503-local-co'],
  covered: 'Failed original startup read preserves exact Error and same scheduler retries once. Concurrent starts share pending result; stop waits pending failed/successful startup before settling. Successful start promise identity and cached stop identity retained; stop during held native read produces zero late timer acquisition and stopped scheduler cannot restart.',
  remaining: 'Empty native store with injected startup read and timer interception; no real scheduled-task dispatch, arbitrary internal phase rollback, manual tick drain, mutation cancellation, forced deadline or logger-fault guarantee. Existing CR05/CR06 histories remain captured with later scheduler drift explicit.',
  report: 'reviews/cron-scheduler-start-repair-0920.md', whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const defect = { id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status, summary: 'Cron scheduler failed startup retains running and concurrent start reports readiness before original startup settles; stop does not wait startup.',
  owner: 'W5', source: evidence.source, test: evidence.test, assertions: evidence.first_red_assertions, first_red: first.run_id, artifact: first.artifact, repair_evidence: evidence, independent_review: 'W4 pending' };
for (const [path, row] of [[base + '/defects.jsonl', defect], [base + '/changes.jsonl', { id: 'W5-0920-cron-scheduler-start-repair', owner: 'W5', production: evidence.source, evidence, authorization: 'User07:34 reaffirmed R4 all new defects repair authority' }],
  [base + '/coordination-requests.jsonl', { id: 'W5-W4-0920-cron-scheduler-start-review', from: 'W5', to: 'W4', status: 'READY_FOR_REVIEW', report: evidence.report, evidence }]]) {
  const old = read(path); assert.ok(!old.map(JSON.parse).some(value => value.id === row.id)); update(path, old.at(-1), old.at(-1) + '\n' + JSON.stringify(row));
}
const ledger = base + '/reviews/cron-scheduler-start-0920.jsonl'; patches.set(ledger, []);
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!evidence.clauses.includes(row.subrequirement_id)) continue;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  row.cron_scheduler_start_0920 = { evidence, original_remaining_preserved: row.remaining, whole_clause_pass: false }; update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  path === ledger ? '*** Add File: ' + cwd + '/' + path + '\n+' + JSON.stringify(evidence) : '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
