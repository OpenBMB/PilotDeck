import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0655-ao-report-degraded', suffix: 'bn', name: 'W5 0655 Always-On report absence and unknown degrade completed execution with original cold linkage',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR'],
    covered: 'Successful execution followed by absent report tool or explicit report result_unknown remains executed/completed_no_report. Native cold plan, state, one parent history, original cycle linkage and fallback report retain original identities; exact two phase contexts/overrides are released. Persisted report path is relative and internal result path absolute.',
    remaining: 'Gateway events injected; no external report/model effect or complete terminal persistence failure matrix. Original bm path-comparison fixture red retained.', first_fixture_red: 'W5-0503-local-bm' },
  { id: 'W5-0655-ao-report-write-failure', suffix: 'bm', name: 'W5 0655 Always-On failed fallback report write preserves original error and uncertain plan refuses replay',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Injected fallback report write refusal propagates exact original error after two admitted phase submissions; exact contexts/overrides close. Native cold plan retains executing/original cycle, no terminal history is fabricated, and retry returns result_unknown without another dispatch or write.',
    remaining: 'Injected report store failure; no real disk exhaustion, physical effect reconciliation or report/plan/state/history atomic commit guarantee. bm aggregate exit1 belongs other path-comparison fixture.' },
].map(({ suffix, name, ...entry }) => {
  const run = runs.find(value => value.run_id === 'W5-0503-local-' + suffix); assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/DiscoveryReportStore.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 74);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
