import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const run = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-t');
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 15);
const patches = new Map();
const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path;
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const definitions = [
  ['migration-plan-schema', 36, ['always-on/TYPES/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], 'Future plans with valid legacy state refuse before any cycle or state writes.'],
  ['migration-plan-retry', 37, ['always-on/PERSIST/BEHAVIOR'], 'Exact plan-write EIO after state commit resumes original linkage on cold attempt; one cycle, next attempt no-op.'],
  ['scheduler-timer-drain', 38, ['always-on/LIFE/BEHAVIOR'], 'Real timer admits one fire, stop waits original gate while lock held, releases lock and suppresses subsequent timer effect.'],
];
const added = definitions.map(([id, index, clauses, covered]) => ({ id: 'W5-0533-' + id, status: 'AUTHOR_EXECUTED_BOUNDED', clauses,
  assertions: [names[index]], test: spec, source: [index === 38 ? 'src/always-on/runtime/DiscoveryScheduler.ts' : 'src/always-on/storage/WorkCycleStore.ts'],
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, covered,
  remaining: 'W4 independent review and non-local platform/power-loss guarantees remain separate.', whole_clause_pass: false, independent_review: 'W4 pending' }));
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const lines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(lines.length, 36);
const repaired = [];
for (const line of lines) {
  const row = JSON.parse(line);
  if (row.status !== 'CONFIRMED_PRODUCTION_COUNTEREXAMPLE') continue;
  assert.ok(run.passing.some(value => value.endsWith(row.assertions[0])));
  row.status = 'FIXED_PENDING_REVIEW'; row.first_red_run_id = row.run_id;
  row.repair_evidence = { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions: row.assertions };
  row.authorization_correction = 'R4 production repair authorization remained effective; 05:33 explicit user delegation confirms these six defects are assigned. Earlier no-production limitation applied to independent review only.';
  row.remaining = 'Preserved original counterexample repaired; W4 independent review pending. No whole-clause acceptance.';
  repaired.push(row);
  update(ledger, line, JSON.stringify(row));
}
assert.equal(repaired.length, 7);
update(ledger, lines.at(-1), [lines.at(-1), ...added.map(JSON.stringify)].join('\n'));
const all = [...repaired, ...added];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = all.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence = row.continuation_0503.evidence.map(entry => {
    const repairedEntry = repaired.find(value => value.id === entry.id);
    return repairedEntry ? { ...entry, status: repairedEntry.status, repair_evidence: repairedEntry.repair_evidence, remaining: repairedEntry.remaining } : entry;
  });
  row.continuation_0503.evidence.push(...added.filter(entry => entry.clauses.includes(row.subrequirement_id)));
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const ids = ['W5-CR-02', 'W5-CR-03', 'W5-AO-02', 'W5-AO-03', 'W5-AO-04', 'W5-AO-05'];
for (const line of readFileSync(base + '/defects.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!ids.includes(row.id)) continue;
  row.status = 'FIXED_PENDING_REVIEW'; row.authorization_correction = 'Assigned authorized R4 repair, explicitly reaffirmed by user delegation 05:33; prior NO_PRODUCTION_REPAIR_AUTHORITY classification was incorrect.';
  row.repair_evidence = { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions: run.passing };
  row.note = 'Original ID, first-red run/log and valid assertion preserved. Added finding outside original 67 denominator. W4 independent review pending.';
  update(base + '/defects.jsonl', line, JSON.stringify(row));
}
for (const line of readFileSync(base + '/coordination-requests.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!ids.includes(row.source_obligation_id)) continue;
  row.status = 'FIXED_PENDING_REVIEW'; row.owner_wave = 'W4'; row.repair_evidence = run.artifact;
  row.scope_note = 'Authorized W5 production fix completed; written handoff to W4 only, no cross-chat message. Original 67 denominator unchanged.';
  update(base + '/coordination-requests.jsonl', line, JSON.stringify(row));
}
const changes = [
  ['src/cron/storage/CronStoreMigration.ts', ['W5-CR-02'], 'Refuse migration rewrite of unsupported task-file schema.'],
  ['src/cron/storage/CronTaskStore.ts', ['W5-CR-03'], 'Reject unknown persisted status before normalization/admission.'],
  ['src/always-on/runtime/DiscoveryFire.ts', ['W5-AO-02', 'W5-AO-03'], 'Include prelude and both execution claims in exact cleanup finally; refuse executing or unknown rerun before effects.'],
  ['src/always-on/storage/WorkCycleStore.ts', ['W5-AO-04', 'W5-AO-05'], 'Validate migration schemas before writes, reuse original partial cycle, and route plan linkage through its mutation owner.'],
].map(([file, defects, intent]) => ({ id: 'W5-0533-' + file.split('/').at(-1), file, defects, intent, status: 'FIXED_PENDING_REVIEW', evidence: run.artifact,
  before_snapshots: ['/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-local-r/candidate.json', '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-local-q/candidate.json'] }));
const changeLines = readFileSync(base + '/changes.jsonl', 'utf8').trim().split('\n');
update(base + '/changes.jsonl', changeLines.at(-1), [changeLines.at(-1), ...changes.map(JSON.stringify)].join('\n'));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
