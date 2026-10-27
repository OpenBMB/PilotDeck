import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bo'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0705-automation-manifest-fields', name: 'W5 0705 native Cron and Always-On manifests preserve scoped owners and reject unsatisfied declared dependencies',
    clauses: ['cron/MAN/BEHAVIOR', 'always-on/MAN/BEHAVIOR', 'cron/UNI-01/BEHAVIOR', 'always-on/UNI-01/BEHAVIOR'],
    covered: 'Actual native Cron, borrowed Cron store and native Always-On assembly records preserve normalized project instance/contract/implementation/owner, declared methods/version, state authority, lifecycle keys, observation limits and empty capability/alternative sets. Borrowed dependencies precede consumer with exact provider IDs/methods and disposal owner; records deeply frozen. Removing each provider or changing required version/method/required or safety capability rejects; absent optional capability with default validates. Borrowed Cron store disposal remains zero.',
    remaining: 'Selected project manifests only; declarations are not physical lifecycle proof. Empty native capability sets do not certify external capabilities; optional default validation does not execute fallback. Full W1 graph, arbitrary provider activation/rollback and manager profile variations remain open.' },
  { id: 'W5-0705-automation-dependency-refusal', name: 'W5 0705 automation invalid consumed methods refuse before provider acquisition and Gateway binding remains usable',
    clauses: ['cron/MAN/BEHAVIOR', 'always-on/MAN/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'cron/UNI-04/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR'],
    covered: 'Missing storage create, session catalog list or transcript digest refuses before counting provider acquisition. Each of seven consumed Cron store methods is independently omitted and refused. Each Gateway submit/abort/close omission refuses, a subsequent complete binding succeeds, duplicate binding refuses, and stop makes zero injected Gateway calls.',
    remaining: 'Constructor/binding admission only, no provider partial-acquisition or active resource cleanup failure matrix. Borrowed surface methods checked structurally; semantic compatibility of arbitrary providers is unproved.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/cron/runtime/CronRuntime.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/agent/runtime/DomainModuleAssembly.ts', 'src/composition/moduleAssembly.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending; W1 full graph ownership retained' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 76);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
