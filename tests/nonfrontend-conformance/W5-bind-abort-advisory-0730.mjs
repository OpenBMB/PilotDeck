import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bx'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0730-ao-abort-failure-drain', name: 'W5 0730 Always-On failed exact-run abort preserves admitted context and stop drains original execution',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Public abort sends exact original execute child/session/reason and catches injected rejection into abort_failed/original message. Original context/override/executing claim remain admitted; stop waits original held execution, late rerun returns not_ready. Release completes original report/history once, both contexts/overrides close, no extra abort.',
    remaining: 'Injected cancellation transport and phase terminal; cancellation failure does not prove physical cancel. No hanging transport deadline or forced termination guarantee.' },
  { id: 'W5-0730-ao-advisory-failures', name: 'W5 0730 Always-On advisory phase event observer and turn log failures retain original confirmed history',
    clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR'],
    covered: 'Injected phase append, both turn-log appends and both observer callbacks reject/throw, yet actual Fire retains executed result/no error, completed_no_report cold plan and one original executed parent history. Exact phase identities still reach shared live entity sink; contexts/overrides clean. Failed diagnostics do not fabricate terminal business failure.',
    remaining: 'Advisory log loss remains real observation gap; no successful durable phase/event history or replay completeness. Injected writers/Gateway only; detached phase event promises are allowed to settle, not certified owner shutdown drain.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 90);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
