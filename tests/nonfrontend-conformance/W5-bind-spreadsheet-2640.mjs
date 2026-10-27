import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const roots = ['632', '634'].map(id => join(artifacts, 'W5/r1710-frozen' + id + '-a'));
const runs = roots.map(root => JSON.parse(read(join(root, 'receipt.json'))));
assert.deepEqual(runs.map(run => run.executions.map(row => [row.exit_code, row.passing.length])), [[[0, 8], [0, 0]], [[0, 1]]]);
assert.match(read(runs[0].executions[1].artifact), /Tests\s+2 passed \| 7 skipped \(9\)/);
const preservation = [];
for (const run of runs) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const row of run.preserved) {
    assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
    assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime);
    preservation.push({ file: row.original, mtime: row.original_mtime, exact_bytes_equal: true });
  }
}
const production = 'ui/server/services/spreadsheetPreview.js';
assert.ok(readFileSync(join(runs[0].source, production)).equals(readFileSync(join(runs[1].source, production))));
const relations = [];
for (const name of ['snapshot', 'interactive-snapshot', 'publication', 'refresh', 'library']) {
  const file = 'tests/nonfrontend-conformance/W6-remediation-spreadsheet-' + name + '.spec.mjs';
  const previous = read(join(artifacts, 'W6/remediation/repair624', file));
  const current = read(join(runs[0].source, file));
  const normalized = current.replace('      withSpreadsheetSourceLock: (_source, callback) => callback(),\n', '');
  assert.equal(normalized, previous, file);
  relations.push({ file, prior: 'repair624', current: 'repair632', retained: true,
    adaptation: name === 'interactive-snapshot' ? 'Only immediate source-lock callback injected for existing extracted interactive function test; no assertion changed.' : 'Exact bytes equal.' });
}
const report = 'reviews/w6-spreadsheet-source-2640.md';
const entry = { id: 'W5-2640-W6-SPREADSHEET-SOURCE', disposition: 'ACCEPTED_BOUNDED_EVIDENCE', report,
  requests: ['W6-SPREADSHEET-SOURCE-DRAIN-632', 'W6-SPREADSHEET-NATIVE-CHAIN-634'],
  source: { run_id: runs[0].run_id, separate_counts: [8, 2], original_skipped: 7,
    covered: 'Three public entries forced during admitted sheet publication and conversion wait before invalidation; original native output remains usable. Failed predecessor preserves exact error and releases successor; unrelated source proceeds; lock inventory empty. Original XML2/2 with7 skipped separately.',
    boundary: 'AST-selected original functions; deterministic sync native stat/mkdir/rm substitutions and controlled ZIP/converter. Same-process path.resolve identity only.' },
  native: { run_id: runs[1].run_id, count: 1,
    covered: 'Full original spreadsheet module function chain with actual ExcelJS/JSZip/native files. Held converter reads selected original package preserving sheet order/hidden state/cell/formula/merge; forced queued manifest sees replacement and next extraction new value; two conversions/empty locks.',
    boundary: 'Imports supplied through VM, cache key opaque, external LibreOffice replaced by held native source read. No rendered PDF or actual converter acceptance.' },
  remaining: 'Symlink aliases, cross-process locking, hung converter cancellation, crash durability, mutation before source read and actual LibreOffice/platform rendering remain outside this review.',
  excluded: [
    { log: 'spreadsheet-source-red627.log', reason: '4/4 weak async schedule did not establish admission to invalidation; excluded as proof.' },
    { log: 'spreadsheet-source-red628.log', reason: 'Effective original2/4 native ENOENT counterexample retained.' },
    { snapshot: 'repair630', reason: 'Unexecuted temporary method typo snapshot; no run attributed.' },
    { log: 'spreadsheet-native633.log', reason: 'Missing promisify harness initialization failure, excluded.' },
  ], preservation, relations,
  frozen: runs.map(run => ({ source: run.source, files: run.comparisons.length, artifact: run.artifact,
    current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))).map(({ file }) => file) })),
  counting: 'One new bounded repair group46 to47. Native chain corroborates the same source-drain repair, not a second repair. Twelve prior controls retained by five test relations, not rerun/recounted. W5 selected greens302/historical41 first reds/31 W5 findings unchanged.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, report), '# W5 Frozen Spreadsheet Source Review 2640\n\nACCEPTED_BOUNDED_EVIDENCE for one source-drain repair.\n\n' + entry.source.covered + '\n\n' + entry.source.boundary + '\n\n' + entry.native.covered + '\n\n' + entry.native.boundary + '\n\n' + entry.remaining + '\n\nThree historical logs preserved bytes/mtime, including weak6274/4, effective6282/4 and setup633 failure; unexecuted630 is not a test result. Production632 equals634; five retained tests compared, interactive fixture adds only immediate lock callback. Frozen file counts: ' + entry.frozen.map(row => row.files).join('/') + '.\n\n' + entry.counting + '\n\nGoal active; no production change, provider send, shared build or cross-chat message.\n');
const runsFile = join(base, 'runs.jsonl');
for (const run of runs) {
  const before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
  run.independent_disposition = entry.disposition; run.review_report = report; replace(runsFile, before, JSON.stringify(run));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: entry.disposition, source_requests: entry.requests,
  report, bounded_w6_groups: 47, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], report, accepted_bounded_w6_groups: 47,
  unique_selected_green_names: 302, whole_clause_pass: false }]);
const update = 'Checkpoint2640: W6 source-drain632 independent8/8 plus separate original XML2/2 with7 skipped; full original module/actual ExcelJS-JSZip/native file chain6341/1 corroborates same repair. Frozen production632=634/five retained-test relations/three historical logs preserved, weak627 and setup633 excluded. One bounded W6 repair group46 to47, not two; W5 greens302/historical41 reds/31 findings unchanged. Same-process resolved-path scope, native LibreOffice/crash/multiprocess excluded. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(roots[0], 'validation-2640.json'), JSON.stringify({ exit_code: 0, separate_counts: [8, 2, 1], original_skipped: 7,
  frozen_file_counts: entry.frozen.map(row => row.files), historical_logs_preserved: 3, retained_test_relations: 5,
  bounded_w6_groups: 47, selected_w5_green_names: 302, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ bounded_w6_groups: 47, counts: [8, 2, 1], selected_w5: 302 }));
