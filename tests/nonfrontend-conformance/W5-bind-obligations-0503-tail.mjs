import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const definitions = [
  ['ao-prelude-failure', 31, 'q', ['always-on/LIFE/BEHAVIOR'], ['src/always-on/runtime/DiscoveryFire.ts:615'], 'Original catalog rejection and zero submits; discovery registration remains after public run rejects, before its cleanup try begins.', 'Related W5-AO-02 phase; override assertion not reached, source-only for that resource.'],
  ['ao-killed-process', 32, 'q', ['always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/runtime/AlwaysOnRuntime.ts:305', 'src/always-on/runtime/DiscoveryFire.ts'], 'Actual child SIGKILL after original execution admission with disk status executing; cold start/rerun submits again before reporting unknown.', 'W5-AO-03 confirmed; fake Gateway, no real external effect or power-loss claim.'],
  ['ao-migration-future', 33, 'r', ['always-on/TYPES/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'], ['src/always-on/storage/WorkCycleStore.ts:109'], 'Migration rewrites schemaVersion999 state, removes currentWorkspace and adds cycle linkage.', 'W5-AO-04 confirmed; plans assertion follows failing state assertion and is source-only.'],
  ['ao-migration-partial', 34, 'r', ['always-on/PERSIST/BEHAVIOR'], ['src/always-on/storage/WorkCycleStore.ts:109'], 'Exact state-write EIO leaves cycle committed; second cold migration skips repair, leaving activeWorkCycleId absent.', 'W5-AO-05 confirmed; no production repair authorized.'],
  ['config-consumers', 35, 'r', ['always-on/CONFIG/BEHAVIOR', 'cron/CONFIG/BEHAVIOR'], ['src/always-on/runtime/DiscoveryScheduler.ts', 'src/cron/runtime/CronRuntime.ts'], 'Parsed dailyBudget0 blocks real scheduler before fire; parsed cron enabledfalse refuses create.', 'Only selected configuration consumer paths; other profiles and values remain separate.'],
];
const entries = definitions.map(([id, index, suffix, clauses, source, covered, remaining]) => {
  const run = runs.find(run => run.run_id === 'W5-0503-local-' + suffix); const name = names[index]; assert.ok(run && name);
  assert.ok([...run.passing, ...run.failing].some(line => line.endsWith(name)), name);
  return { id: 'W5-0503-' + id, status: run.failing.some(line => line.endsWith(name)) ? 'CONFIRMED_PRODUCTION_COUNTEREXAMPLE' : 'AUTHOR_EXECUTED_BOUNDED',
    clauses, assertions: [name], test: spec, source, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, covered, remaining,
    whole_clause_pass: false, independent_review: 'W4 pending' };
});
// The matrix names this category CONF, while earlier runner definitions used CONFIG.
for (const entry of entries) entry.clauses = entry.clauses.map(id => id.replace('/CONFIG/', '/CONF/'));
const patches = new Map();
const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path;
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl';
const oldLines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(oldLines.length, 31);
update(ledger, oldLines.at(-1), [oldLines.at(-1), ...entries.map(JSON.stringify)].join('\n'));
const clauseLines = readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n');
for (const entry of entries) for (const id of entry.clauses) assert.ok(clauseLines.some(line => JSON.parse(line).subrequirement_id === id), id);
for (const line of clauseLines) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id));
  if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected.map(({ id, assertions, test, source, run_id, artifact, covered, remaining, status }) => ({ id, assertions, test, source, run_id, artifact, covered, remaining, status })));
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
const defects = [
  ['W5-AO-03', entries[1], 'Cold start does not reconcile executing plans; rerunPlan resets their status and dispatches execution.', 'A killed admitted execution must remain unknown and refuse automatic replay of its original effect.'],
  ['W5-AO-04', entries[2], 'migrateFromLegacy parses raw future-schema state and plans without version refusal before multi-file writes.', 'Unsupported state and plan versions must remain untouched by legacy migration.'],
  ['W5-AO-05', entries[3], 'Migration commits cycle then best-effort state/plan writes; any existing cycle makes the next cold attempt return early.', 'Cold retry must complete original cycle linkage after partial migration without creating or losing original identities.'],
].map(([id, entry, before, expected]) => ({ id, canonical_id: id, status: 'CONFIRMED_OPEN_NO_PRODUCTION_REPAIR_AUTHORITY', source: entry.source,
  before, actual: entry.covered, expected, first_red: entry.run_id, artifact: entry.artifact, test: spec, assertion: entry.assertions[0],
  owner: 'W5 Always-On production owner; repair authorization separate', independent_review: 'W4 pending', note: entry.remaining }));
for (const [path, rows] of [[base + '/defects.jsonl', defects], [base + '/coordination-requests.jsonl', defects.map(defect => ({
  request_id: defect.id + '-REPAIR', source_obligation_id: defect.id, owner_wave: 'W5', status: defect.status, files: defect.source,
  assertion: defect.expected, artifact: defect.artifact, scope_note: 'W5 written coordination only; no messages or production repair.' }))]]) {
  const lines = readFileSync(path, 'utf8').trim().split('\n');
  for (const row of rows) assert.ok(!lines.some(line => line.includes(row.id ?? row.source_obligation_id)));
  let last = lines.at(-1);
  if (path.endsWith('/defects.jsonl')) {
    const ao02 = JSON.parse(last); assert.equal(ao02.id, 'W5-AO-02');
    ao02.related_counterexamples = [{ run_id: entries[0].run_id, assertion: entries[0].assertions[0], artifact: entries[0].artifact,
      actual: entries[0].covered, limitation: entries[0].remaining }];
    last = JSON.stringify(ao02);
  }
  update(path, lines.at(-1), [last, ...rows.map(JSON.stringify)].join('\n'));
}
const runPath = base + '/runs.jsonl'; const line = readFileSync(runPath, 'utf8').trim().split('\n').find(line => JSON.parse(line).run_id === 'W5-0503-w6-channel-a');
const run = JSON.parse(line); run.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; run.author_approval_required = false; run.review_report = 'reviews/W6/channel-generation-0503.md';
update(runPath, line, JSON.stringify(run));
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
