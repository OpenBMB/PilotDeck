import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bv'); assert.equal(run.exit_code, 0);
const name = 'W5 0715 Cron manager stop fences late startup enumeration and preserves original provider failure';
assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0715-cron-manager-start-stop', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name],
  clauses: ['cron/LIFE/BEHAVIOR', 'cron/MAN/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  source: ['src/cron/runtime/CronManager.ts'], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  covered: 'Two original startup enumeration variants held before provider acquisition. Repeated manager stop shares completion and returns while enumeration remains pending; late successful enumeration then rejects draining before project create/record, late failure preserves exact original Error. Zero Gateway effects/acquisition and post-stop start/create refusal.',
  remaining: 'Explicit stop-before-enumeration completion behavior, not waiting all startup promises. Already-acquiring/starting project resources, manager partial acquisition rollback and concurrent start calls remain unproved.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 88);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
