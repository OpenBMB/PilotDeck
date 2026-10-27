import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const run = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-bz');
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const entries = [
  { id: 'W5-0740-cron-public-abort-refusal',
    assertions: ['W5 0740 Cron public stopTask abort refusal preserves original error and shutdown drains the admitted turn'],
    clauses: ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
    covered: 'Public stopTask sends exact original task/run/session abort and rejects with the original Error identity. Admitted task/context remains running with no history/close. Repeated public stop shares one pending promise, catches shutdown abort refusal, seals create admission and waits original iterator. Original aborted terminal becomes stopped, one cold history, task removed and exact session closed once.',
    remaining: 'Gateway abort is injected and rejected, then original iterator voluntarily yields aborted. Physical cancellation, hung original iterator/deadline and full startup acquisition drain remain unproved. A stop request flag remains set after rejected stopTask, so stopped outcome describes requested shutdown, not successful abort.' },
  { id: 'W5-0740-cron-public-event-drain',
    assertions: ['W5 0740 Cron public shutdown waits admitted event persistence before callback terminal history and session release'],
    clauses: ['cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
    covered: 'Public runtime stop waits original native appendRunEvent in success and refusal variants. While held, no callback/history/close and original task remains running. Success preserves completed result despite shutdown abort request. Refusal persists original result_unknown/error and unknown task with no callback. Each variant has one original dispatch/append/history, cleared active map and one exact session close after drain.',
    remaining: 'Native store methods are delayed/rejected in-process with injected Gateway. No actual kill/fsync/cross-process guarantee or all public shutdown profiles. Shutdown release of unknown task session is distinct from Fire-only no-release semantics. AO detached phase-event shutdown red remains separate.' },
].map(entry => ({ ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts'],
  test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts', run_id: run.run_id, artifact: run.artifact,
  candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' }));
for (const entry of entries) for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
const patches = new Map(); const update = (path, before, after) => {
  patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 93);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
