import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const read = path => readFileSync(path, 'utf8').trim().split('\n'); const runs = read(base + '/runs.jsonl').map(JSON.parse);
const regression = runs.find(row => row.run_id === 'W5-0503-local-ca'); const repair = runs.find(row => row.run_id === 'W5-0503-query-boundary-j');
for (const run of [regression, repair]) { assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); }
const patchMap = new Map(); const update = (path, before, after) => patchMap.set(path, [...(patchMap.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const fixed = ['W5-AO-11', 'W5-AO-12']; const repaired = new Map();
for (const line of read(base + '/reviews/query-counterexamples-0725.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.defect_id)) continue;
  for (const name of entry.assertions) assert.ok(repair.passing.some(value => value.endsWith(name)));
  entry.status = 'AUTHOR_COUNTEREXAMPLE_REPAIRED_PENDING_REVIEW'; entry.repair_evidence = { run_id: repair.run_id, artifact: repair.artifact, candidate: repair.candidate,
    regression_run_id: regression.run_id, report: 'reviews/lifecycle-repair-0755.md' };
  entry.remaining = 'Original first red preserved. User R4 repair authorization reaffirmed at07:34; repaired locally in original owner files, selected repair/regression greens only. Independent W4 review pending; no whole-clause or OS/platform durability acceptance.';
  repaired.set(entry.id, entry); update(base + '/reviews/query-counterexamples-0725.jsonl', line, JSON.stringify(entry));
}
for (const line of read(base + '/defects.jsonl')) {
  const entry = JSON.parse(line); if (!fixed.includes(entry.id)) continue;
  entry.status = 'FIXED_PENDING_REVIEW'; entry.owner = 'W5 original Always-On owner files; R4 authorization reaffirmed07:34';
  entry.repair_evidence = [...repaired.values()].find(value => value.defect_id === entry.id).repair_evidence;
  update(base + '/defects.jsonl', line, JSON.stringify(entry));
}
const entries = [
  { id: 'W5-0755-ao-start-reentry-drain', assertions: ['W5 0755 Always-On scheduler startup failure retries original owner and stop drains pending failed startup'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'], source: ['src/always-on/runtime/DiscoveryScheduler.ts'],
    covered: 'Concurrent starts return original startup promise. Native dormant read first rejects with original Error identity; same scheduler retries, rereads and acquires exactly one watcher; repeated start is idempotent and stop closes once. Separate stop-during-first-read shares stop promise, remains pending until original failure, then resolves without watcher or later restart acquisition.',
    remaining: 'Delayed native state plus fake fs.watch acquisition only; no physical OS watcher failure or full manager partial-constructor rollback.' },
  { id: 'W5-0755-ao-manager-seal-drain', assertions: ['W5 0755 Always-On manager seals all controls and drains both original project runs before shutdown resolves'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'], source: ['src/always-on/runtime/AlwaysOnManager.ts'],
    covered: 'Two original native project executions held concurrently. Manager repeated stop returns same promise; both projects refuse rerun/apply/abort and manager refuses start/bind. Releasing first project retains pending shutdown; releasing second finishes four total execute/report submits, four exact session closes, cleaned overrides and one cold executed history/completed_no_report plan per project.',
    remaining: 'Injected Gateway voluntarily settles. No physical abort/deadline guarantee; scheduler phase-event drain AO10 remains separate and unrepaired in this group.' },
].map(entry => ({ ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  run_id: regression.run_id, artifact: regression.artifact, candidate: regression.candidate, whole_clause_pass: false, independent_review: 'W4 pending' }));
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 95);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of read(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); let changed = false;
  for (const entry of row.query_counterexamples_0725?.evidence ?? []) if (repaired.has(entry.id)) { Object.assign(entry, repaired.get(entry.id)); changed = true; }
  const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (selected.length) { row.continuation_0503.evidence.push(...selected); changed = true; }
  if (changed) update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patchMap].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
