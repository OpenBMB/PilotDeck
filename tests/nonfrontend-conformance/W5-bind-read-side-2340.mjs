import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-read-side-original-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 3); assert.deepEqual(run.drift, []);
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const typecheck = join(root, 'typecheck-2340.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => row.run_id !== run.run_id)
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.equal(new Set(assertions).size, 3); assert.ok(assertions.every(name => !historical.has(name)));
const entry = { id: 'W5-2340-read-side-original', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/RUNTIME/BEHAVIOR', 'always-on/EXT/BEHAVIOR', 'always-on/PROJECTION/BOUNDARY'],
  source: ['src/always-on/runtime/AlwaysOnRuntime.ts', 'src/session/history/ProjectSessionReadSideBundle.ts',
    'src/session/history/ProjectSessionTranscriptReader.ts'],
  test: candidate.tests[0], run_id: run.run_id, candidate: run.candidate, artifact: run.artifact, assertions,
  covered: 'Unchanged original three tests execute concrete selected-provider in-memory persistence and catalog identity, transcript sequence read after real storage append, exact explicit catalog/reader override identity, and ProjectSessionCatalogUnavailableError while exact history remains provider-backed. W5 caller assembly reference is createAlwaysOnRuntime forwarding readSide.catalog/transcriptReader; original runtime consumer2320 separately executed selected provider behavior.',
  remaining: 'Read-only dependency evidence, not independent Session-owner acceptance. In-memory provider and virtual roots; no JSONL byte/read limit, filesystem durability, multi-process catalog completeness, concurrent provider or crash guarantee. ChatDigestBuilder comment mentions lightweight128KB/head-tail, but actual selected default ProjectSessionTranscriptReader uses readAgentProjectSessionPersistence full validation before digest extraction; do not infer a physical read bound from injected consumer tests. W1 source unchanged.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_file_comparisons: candidate.files.length,
  independent_review: 'W4 pending', report: 'reviews/ao-read-side-original-2340.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Original Read-Side Assembly 2340\n\nAUTHOR_EXECUTED_BOUNDED unchanged original3/3, current test/imported-dependency diagnostics0.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\nThree new distinct names274 to277; historical41 first-red assertions/31 findings and35 bounded W6 groups retained. No production edit, parent/full-closure/independent owner acceptance. Goal active; nine known repairs await W4.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.read_side_2340); count++;
  row.read_side_2340 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const update = 'Checkpoint2340: unchanged original read-side bundle3/3, current test/imported-dependency diagnostics0, captured files equal at binding. Selected in-memory provider/catalog/reader, explicit overrides and catalog-unavailable with exact history available. Source note corrects inference from digest lightweight128KB comment: selected native reader performs full persistence validation before prompt extraction, no physical byte-bound claim. Three unique names274 to277; historical41 first reds/31 findings/35 bounded W6 groups retained. PT01 and eight2240 repairs await W4, no response in current W4 coordination file. Goal active; next local consumer inventory remains finite config/projection assertions, cross-owner/native profiles separate.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 277, whole_clause_pass: false }));
const validation = { run_id: 'W5-2340-read-side-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  tests: 3, captured_file_comparisons: candidate.files.length, clause_attachments: count, type_diagnostics: 0,
  new_names: assertions, unique_selected_green_names: 277, historical_first_red_assertions: 41, findings: 31,
  accepted_bounded_w6_groups: 35, whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(root, 'validation-2340.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
