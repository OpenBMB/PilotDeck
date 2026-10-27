import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0725-cron-zero-limit', defect_id: 'W5-CR-04', suffix: 'a', name: 'W5 0725 public Cron history zero limit returns no records without rewriting original source',
    clauses: ['cron/CALL/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-06/BEHAVIOR'], source: ['src/cron/storage/CronTaskStore.ts:105', 'src/cron/runtime/CronRuntime.ts:320'],
    actual: 'Public runtime listTasks includeHistory:true limit:0 returns original full history. records.slice(-Math.max(0,limit)) becomes slice(-0), equivalent to slice(0). Query preserves source bytes/mtime.',
    expected: 'Explicit result bound0 must return no records or reject invalid input rather than expand to all history.',
    remaining: 'No production repair in current supplement scope; other limit inputs and manager consistency remain separate.' },
  { id: 'W5-0725-ao-event-version', defect_id: 'W5-AO-06', suffix: 'a', name: 'W5 0725 Always-On future event version is explicitly refused before presenting successful history',
    clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'], source: ['src/always-on/storage/AlwaysOnEventStore.ts:28', 'src/always-on/protocol/types.ts:169'],
    actual: 'readEvents accepts decoded schemaVersion999/future-phase as a successful event; no version error. Original bytes/mtime remain unchanged.',
    expected: 'Unsupported persisted event version must explicitly refuse supported-history interpretation.',
    remaining: 'No repair; schema/version admission boundary is distinct from prior malformed-JSON skip evidence.' },
  { id: 'W5-0725-ao-event-required-field', defect_id: 'W5-AO-06', suffix: 'b', name: 'W5 0725 Always-On decoded event missing timestamp is explicitly refused or excluded from successful records',
    clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR'], source: ['src/always-on/storage/AlwaysOnEventStore.ts:28', 'src/always-on/protocol/types.ts:169'],
    actual: 'A decoded event missing required timestamp is returned in successful records; explicit exclusion/refusal assertion fails. Original bytes/mtime unchanged. Earlier a weaker no-TypeError assertion passed but did not establish shape validation.',
    expected: 'Missing required event identity/timestamp must explicitly refuse or be excluded from successful typed event records.',
    remaining: 'No repair; arbitrary shapes/order/since combinations remain unproved. Weak preliminary a green is not accepted as schema evidence.' },
].map(({ suffix, name, ...entry }) => {
  const run = runs.find(value => value.run_id === 'W5-0503-query-boundary-' + suffix); assert.equal(run.exit_code, 1);
  assert.ok(run.failing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_COUNTEREXAMPLE_UNREPAIRED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts',
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false,
    independent_review: 'W4 pending', denominator: 'Added findings outside original67' };
});
const defects = [
  { id: 'W5-CR-04', entries: entries.filter(entry => entry.defect_id === 'W5-CR-04'), summary: 'Cron explicit zero history limit expands to all records.' },
  { id: 'W5-AO-06', entries: entries.filter(entry => entry.defect_id === 'W5-AO-06'), summary: 'Always-On event reads trust decoded JSON without version/required-field admission.' },
].map(({ entries: selected, ...item }) => ({ ...item, canonical_id: item.id, status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  source: [...new Set(selected.flatMap(entry => entry.source))], first_red: selected[0].run_id, artifact: selected[0].artifact,
  test: selected[0].test, assertions: selected.map(entry => entry.assertions[0]), additional_evidence: selected.slice(1),
  actual: selected.map(entry => entry.actual), expected: selected.map(entry => entry.expected), owner: 'W5 evidence; repair requires separate scope',
  independent_review: 'W4 pending', note: 'No production edits; preserve first reds; added finding outside original67 denominator.' }));
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const path = base + '/reviews/query-counterexamples-0725.jsonl';
assert.throws(() => readFileSync(path));
patches.set(path, null);
const defectPath = base + '/defects.jsonl'; const old = readFileSync(defectPath, 'utf8').trim().split('\n');
assert.ok(!old.map(JSON.parse).some(row => defects.some(item => item.id === row.id)));
update(defectPath, old.at(-1), [old.at(-1), ...defects.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.query_counterexamples_0725 = { report: 'reviews/query-counterexamples-0725.md', evidence: selected,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => hunks === null
  ? '*** Add File: ' + cwd + '/' + path + '\n' + entries.map(entry => '+' + JSON.stringify(entry)).join('\n')
  : '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
