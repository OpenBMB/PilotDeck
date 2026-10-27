import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const runs = read(base + '/runs.jsonl').map(JSON.parse);
const first = runs.find(row => row.run_id === 'W5-0503-cron-runtime-start-a'); assert.equal(first.exit_code, 1); assert.equal(first.failing.length, 1);
const final = runs.find(row => row.run_id === 'W5-0503-cron-runtime-start-d'); assert.equal(final.exit_code, 0); assert.equal(final.passing.length, 4); assert.deepEqual(final.drift, []);
const assertions = final.passing.map(line => line.replace(/^ok \d+ - /, '')); assert.ok(first.failing[0].endsWith(assertions[0]));
const evidence = { id: 'W5-0940-cron-runtime-start', defect_id: 'W5-CR-08', status: 'FIXED_PENDING_REVIEW', assertions,
  clauses: ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'], source: ['src/cron/runtime/CronRuntime.ts'],
  test: 'tests/nonfrontend-conformance/W5-cron-runtime-start-0930.spec.ts', first_red: first.run_id, first_red_assertions: assertions.slice(0, 1),
  run_id: final.run_id, artifact: final.artifact, candidate: final.candidate,
  regression_run_ids: ['W5-0503-cron-acquisition-f', 'W5-0503-cron-manager-stop-g'],
  covered: 'Native future task reproduces session override resurrection after stop. Original runtime now publishes shared startup promise before initialization, checks stopping between phases and before each policy registration, awaits startup settlement before final task-session cleanup. Concurrent original startup refusal preserves Error identity and same owner retries; successful repeated start performs no new reads. Stop waits held first read or policy refresh and preserves original caller refusal; cached stop and rejection of later start retained.',
  remaining: 'Only native future once task and empty native store, held initial read and policy refresh. No arbitrary migration/recovery phase rollback, store mutation cancellation, direct public mutation drain, manual scheduler tick drain, physical abort or forced deadline. Admitted phase may finish work while stop waits; no claim of cancellation or all cleanup failure aggregation. Prior reviews retain historical captured dependencies.',
  report: 'reviews/cron-runtime-start-repair-0940.md', whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const defect = { id: evidence.defect_id, canonical_id: evidence.defect_id, status: evidence.status,
  summary: 'Cron runtime stop finishes while original initialization is pending; resumed startup registers session overrides after final cleanup.',
  owner: 'W5', source: evidence.source, test: evidence.test, assertions: evidence.first_red_assertions, first_red: first.run_id, artifact: first.artifact, repair_evidence: evidence, independent_review: 'W4 pending' };
for (const [path, row] of [[base + '/defects.jsonl', defect], [base + '/changes.jsonl', { id: 'W5-0940-cron-runtime-start-repair', owner: 'W5', production: evidence.source, evidence, authorization: 'User07:34 reaffirmed R4 all new defects repair authority' }],
  [base + '/coordination-requests.jsonl', { id: 'W5-W4-0940-cron-runtime-start-review', from: 'W5', to: 'W4', status: 'READY_FOR_REVIEW', report: evidence.report, evidence }]]) {
  const old = read(path); if (process.argv[2] !== 'clauses') assert.ok(!old.map(JSON.parse).some(value => value.id === row.id)); update(path, old.at(-1), old.at(-1) + '\n' + JSON.stringify(row)); }
const ledger = base + '/reviews/cron-runtime-start-0940.jsonl'; patches.set(ledger, []);
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!evidence.clauses.includes(row.subrequirement_id)) continue;
  if (process.argv[2] === 'clauses' && row.subrequirement_id !== process.argv[3]) continue;
  row.cron_runtime_start_0940 = { evidence, original_remaining_preserved: row.remaining, whole_clause_pass: false }; update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) =>
  path === ledger ? '*** Add File: ' + cwd + '/' + path + '\n+' + JSON.stringify(evidence) : '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
