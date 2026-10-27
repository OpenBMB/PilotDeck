import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bp'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0705-ao-close-failure', name: 'W5 0705 Always-On phase close failures release registrations and retain original successful report history',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Injected closeSession failure on both successful execution/report phases occurs after exact registry/override deletion. Actual report tool/native stores retain completed original plan/cycle/report, executed state and one original parent history without cleanup error replacing successful result. Both close attempts occur once.',
    remaining: 'Local registration release and advisory close refusal only; physical Gateway session teardown is unproved after rejection. No arbitrary hanging close/provider matrix or external model effect proof.' },
  { id: 'W5-0705-ao-terminal-partial-commit', name: 'W5 0705 Always-On terminal persistence failures preserve original error and expose exact partial commit boundary',
    clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Three injected terminal boundaries propagate exact original error after both phases/cleanup and fallback report persistence. Plan refusal leaves executing/no terminal state; state refusal leaves completed_no_report plan/no terminal state; history refusal leaves completed_no_report plan and executed original state but no history. Exact write order asserted; cold cycle retains original plan. Only executing-plan variant retries and refuses without dispatch.',
    remaining: 'Explicit non-atomic partial commit characterization, not repair or all-file durability guarantee. Completed-plan retry/reconciliation after state/history failure, power loss, real disk errors and cross-process atomicity remain unproved.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/storage/DiscoveryReportStore.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 78);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
