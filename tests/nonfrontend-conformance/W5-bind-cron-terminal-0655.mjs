import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0655-cron-timeout-consumer', suffix: 'bk', name: 'W5 0655 parsed cron timeout reaches original Gateway request and unknown overrides forced failure',
    clauses: ['cron/CONF/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-03/BEHAVIOR'],
    covered: 'Parsed runTimeoutMinutes3 becomes original Gateway timeoutMs180000 with exact task/session/project/run/message. Injected timeout and confirmed error commit cron_run_timeout/failed and delete once task; explicit later result_unknown overrides forced failure and retains original unknown task. One original cold history/delivery and zero active runs in each variant.',
    remaining: 'Gateway terminal events injected; no real180second timer/physical cancellation or external effect proof. bk aggregate exit1 belongs other abort-count fixture.' },
  { id: 'W5-0655-cron-interaction-delivery', suffix: 'bl', name: 'W5 0655 cron repeated unattended interaction aborts exact run once and advisory delivery failure preserves history',
    clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/EXT/BEHAVIOR'],
    covered: 'Repeated permission/elicitation events send one interaction-required abort to exact original run; shutdown may add at most one separate exact-run abort while still draining. Original delivery callback throws after confirmed history; failed interaction record stays committed, one delivery, once task removed and active map drained.',
    remaining: 'Injected event payloads, Gateway and delivery failure; no real prompt/channel adapter or abort transport guarantee. No complete cleanup-failure matrix.',
    first_fixture_red: 'W5-0503-local-bk' },
].map(({ suffix, name, ...entry }) => {
  const run = runs.find(value => value.run_id === 'W5-0503-local-' + suffix); assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/cron/storage/CronTaskStore.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 72);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
