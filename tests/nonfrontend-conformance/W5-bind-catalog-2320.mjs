import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const runs = ['ao-catalog-original', 'ao-catalog-boundaries'].map(group =>
  JSON.parse(read(join(artifacts, 'r0503-' + group + '-a/receipt.json'))));
assert.deepEqual(runs.map(run => run.passing.length), [3, 4]);
const source = ['src/always-on/context/ChatDigestBuilder.ts', 'src/always-on/tool/AlwaysOnChatHistoryTool.ts',
  'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/AlwaysOnRunContextRegistry.ts'];
const captures = runs.map(run => {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  const candidate = JSON.parse(read(run.candidate));
  const importedSource = source.filter(file => candidate.files.includes(file));
  assert.ok(importedSource.includes(source[0]) && importedSource.includes(source[1]));
  if (run === runs[0]) assert.deepEqual(importedSource, source);
  for (const file of [...importedSource, ...candidate.tests]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
  return { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, files: candidate.files.length,
    current_drift: candidate.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))) };
});
const typecheck = join(runs[1].cwd, 'typecheck-2320.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const selected = runs.flatMap(run => run.passing.map(line => line.replace(/^ok \d+ - /, '')));
assert.equal(new Set(selected).size, 7);
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(run => !runs.some(item => item.run_id === run.run_id))
  .flatMap(run => run.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(selected.every(name => !historical.has(name)));
const entry = { id: 'W5-2320-ao-catalog-consumers', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY',
    'always-on/RUNTIME/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR', 'always-on/EXT/BEHAVIOR'],
  source, runs: captures, assertions: selected, counts: [3, 4], typecheck,
  covered: 'Original3 proves injected digest catalog and prompt reader arguments, history alias/metadata/transcript arguments, and public runtime selected storage-provider in-memory transcript/catalog assembly. Boundaries4 proves execution prefix excluded before finite selection, empty prompt entries do not backfill beyond selection, stable aliases and copied prompts, exact catalog/reader Error and undefined propagation with no later reads, retired context before reader I/O, empty transcript before catalog, and unchanged active context/aliases on history errors.',
  remaining: 'Injected readers/catalog and in-memory provider; no physical reader byte limit, durable catalog completeness, pagination, cross-process consistency or crash acceptance. Context is checked on admission only; removal during an admitted read and history title/message projection details remain unexecuted here. Shared current dependency changes listed in captures prevent current whole-closure acceptance; reviewed roots and tests equal. No implementation change.',
  independent_review: 'W4 pending', focused_current_dependency_diagnostics: 0,
  report: 'reviews/ao-catalog-consumers-2320.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Catalog Consumers 2320\n\nAUTHOR_EXECUTED_BOUNDED original3/3 and boundaries4/4, current focused tests/imported-dependency type diagnostics0. Previously executed frozen runs reused without rerun.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\nEach capture differs from current at: '
  + captures[0].current_drift.join(', ') + '. Binder first stopped before writes because boundaries-only capture does not import runtime assembly; corrected to compare imported roots and require runtime assembly in original capture. No capture or test changed. No current complete closure acceptance. Seven distinct names extend264 to271; historical41 first-red assertions/31 findings and35 bounded W6 groups retained. Nine known repairs remain FIXED_PENDING_REVIEW pending W4; no new defect or self acceptance. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let attachments = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_catalog_2320); attachments++;
  row.ao_catalog_2320 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(attachments, entry.clauses.length);
const update = 'Checkpoint2320: previously executed catalog original3/3 and boundaries4/4 now bound, current focused tests/imported-dependency diagnostics0. Injected catalog/prompt reader, selected provider history assembly, finite digest selection/empty no-backfill/copy, exact Error/undefined and context refusal boundaries. Reviewed roots/tests equal; three shared dependency drifts explicit, no current full closure acceptance. Seven new distinct selected names264 to271; historical41 first reds/31 findings/35 bounded W6 groups retained. Nine known repairs await W4; PT01 ownership correction2300 preserved. Next finite history projection/admitted-read context characterization, not physical reader/catalog/cross-process acceptance. Goal active, no production edit or whole clause acceptance.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_ids: runs.map(run => run.run_id), unique_selected_green_names: 271, whole_clause_pass: false }));
const validation = { run_id: 'W5-2320-catalog-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  counts: [3, 4], clause_attachments: attachments, new_unique_names: selected, unique_selected_green_names: 271,
  focused_current_dependency_diagnostics: 0, capture_relations: captures, historical_first_red_assertions: 41,
  findings: 31, accepted_bounded_w6_groups: 35, whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(runs[1].cwd, 'validation-2320.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
