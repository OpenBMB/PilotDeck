import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const run = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-bh');
const name = 'W5 0633 native cron startup and scheduler refuse original unknown persisted status without Gateway effects';
assert.equal(run.exit_code, 0); assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0633-cron-unknown-admission', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  source: ['src/cron/storage/CronTaskStore.ts', 'src/cron/runtime/CronRuntime.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  covered: 'Two fresh native runtime generations read original future-status task. start and runTickOnce reject, zero Gateway effects/active runs, original bytes/mtime unchanged, no run history or original-session observations. stop explicitly rejects original invalid-store recovery error rather than certifying successful teardown.',
  remaining: 'Manual scheduler tick/start with invalid task record, not real timer/external Gateway or every future enum. Stop cannot enumerate sessions when original task file is invalid; no physical-resource teardown claim.',
  first_fixture_red: 'W5-0503-local-bf', additional_fixture_red: 'W5-0503-local-bg',
  whole_clause_pass: false, independent_review: 'W4 pending for new admission assertion; C27 original storage rejection disposition retained' };
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 69);
const patches = ['*** Update File: ' + cwd + '/' + ledger + '\n@@\n-' + old.at(-1) + '\n+' + old.at(-1) + '\n+' + JSON.stringify(entry)];
const hunks = [];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry);
  hunks.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
patches.push('*** Update File: ' + cwd + '/' + base + '/clauses.jsonl\n' + hunks.join('\n'));
console.log('*** Begin Patch\n' + patches.join('\n') + '\n*** End Patch');
