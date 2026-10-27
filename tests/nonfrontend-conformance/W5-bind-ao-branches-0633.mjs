import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0633-ao-second-claim', suffix: 'bd', name: 'W5 0633 Always-On second cycle claim failure releases original phase after persisted executing status',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Injected second cycle addPlan claim error after native executing plan commit preserves exact original error, zero Gateway submits, exact phase close and empty context/override. Cold plan remains executing with original cycle; no cycle plan link exists and public retry refuses error.code=result_unknown without another claim/effect.',
    remaining: 'Rerun branch only; full discovery second-claim fault injection, cleanup failures, physical session teardown and reconciliation remain open.',
    first_fixture_red: 'W5-0503-local-bc' },
  { id: 'W5-0633-ao-plan-index-prelude', suffix: 'bc', name: 'W5 0633 Always-On discovery plan index prelude error cleans original registration before dispatch',
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    covered: 'Actual DiscoveryFire after empty session catalog injects original plan-index read error before dispatch. Exactly one read, zero Gateway submits, exact discovery session close, no context/override and no history file.',
    remaining: 'Injected plan-store error and Gateway close; no real session teardown or cleanup-failure proof. bc mixed aggregate remains exit1 due only other fixture assertion.' },
].map(({ suffix, name, ...entry }) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.ok(run);
  assert.ok(run.passing.some(line => line.endsWith(name))); assert.ok(readFileSync(spec, 'utf8').includes(name));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: spec,
    source: ['src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
    independent_review: 'W4 pending for these new branch assertions; original six-repair C27 disposition retained' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 66);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
