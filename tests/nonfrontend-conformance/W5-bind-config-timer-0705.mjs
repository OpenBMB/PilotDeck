import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bs'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0705-ao-config-timer', name: 'W5 0705 parsed Always-On tick interval reaches real scheduler timer with minimum clamp and one admission',
    clauses: ['always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR'],
    covered: 'Parsed interval0.02minutes schedules one actual1200ms timer despite repeated start; parsed0.001minutes clamps to1000ms. Observing wrapper forwards original native setTimeout unchanged, restored before callbacks. Each real timer admits one fire/native start record, stop awaits held fire, clears lock and refuses manual post-stop tick.',
    remaining: 'Injected fire and wall clock; only selected fractional intervals/minimum clamp, no long-duration drift/jitter or native watcher profile proof. Existing t timer/drain evidence remains separate.' },
  { id: 'W5-0705-ao-preferred-lease', name: 'W5 0705 parsed preferred channel selects exact idle lease with explicit missing preference fallback and busy refusal',
    clauses: ['always-on/CONF/BEHAVIOR', 'always-on/CALL/BEHAVIOR'],
    covered: 'Parsed preferChannel selects exact original idle lease after registry project filtering; foreign busy preferred lease does not enter selected project. Missing preference returns first original lease; any busy selected-project lease blocks before preference. Session/writer identities and registry entries retained.',
    remaining: 'Pure gate/registry consumer, not adapter delivery. Scheduler does not pass evaluation.lease to DiscoveryFire.run; no preferred-channel routing or external channel effect is claimed.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryGates.ts', 'src/always-on/runtime/ChannelLeaseRegistry.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 84);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
