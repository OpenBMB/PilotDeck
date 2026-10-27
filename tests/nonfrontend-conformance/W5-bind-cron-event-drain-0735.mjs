import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-by'); assert.equal(run.exit_code, 0);
const name = 'W5 0735 Cron awaits admitted event append and event persistence refusal records original unknown without replay';
assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0735-cron-event-drain', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name],
  clauses: ['cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  source: ['src/cron/runtime/CronFire.ts', 'src/cron/runtime/CronRuntime.ts'], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  covered: 'Two native event append variants hold original write before completion. Fire drain stays pending, no forwarded callback/history and original task remains running. Successful append completes once with task/session release. Injected append refusal records one original result_unknown/error, retains unknown task, no forwarded callback/release, clears active map; reconstructed runtime start/tick adds no history/effect.',
  remaining: 'Fire-level drain plus separate native recovery, not every public shutdown path. Injected append delay/error and Gateway terminal; no actual kill/fsync/platform durability. AO detached phase events have separate red evidence and are not generalized here.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 92);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
