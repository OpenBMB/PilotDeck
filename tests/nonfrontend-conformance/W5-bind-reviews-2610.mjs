import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const dialogRoot = join(artifacts, 'W5/r1710-frozen626-a'), sheetRoot = join(artifacts, 'W5/r1710-frozen624-b');
const dialog = JSON.parse(read(join(dialogRoot, 'receipt.json'))), sheet = JSON.parse(read(join(sheetRoot, 'receipt.json')));
const original = JSON.parse(read(join(dialogRoot, 'original-w5-2600.json')));
assert.deepEqual(dialog.executions.map(row => [row.exit_code, row.passing.length]), [[0, 4], [0, 15]]);
assert.deepEqual(sheet.executions.map(row => [row.exit_code, row.passing.length]), [[0, 10], [0, 2], [0, 0]]);
assert.match(read(sheet.executions[2].artifact), /Tests\s+2 passed \| 7 skipped \(9\)/);
assert.equal(original.exit_code, 0); assert.equal(original.passing.length, 1);
const preservation = [];
for (const run of [dialog, sheet]) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const row of run.preserved) {
    assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)));
    assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime);
    preservation.push({ file: row.original, mtime: row.original_mtime, exact_bytes_equal: true });
  }
}
const relations = [];
for (const [snapshot, names] of [['623', ['snapshot', 'interactive-snapshot', 'publication', 'refresh']], ['624', ['library']]]) {
  for (const name of names) {
    const file = 'tests/nonfrontend-conformance/W6-remediation-spreadsheet-' + name + '.spec.mjs';
    assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair' + snapshot, file)).equals(readFileSync(join(sheetRoot, file))));
    relations.push({ snapshot, file, exact_bytes_equal: true });
  }
}
assert.ok(readFileSync(join(sheet.source, 'ui/server/services/spreadsheetPreview.js')).equals(readFileSync(join(dialog.source, 'ui/server/services/spreadsheetPreview.js'))));
const currentDrift = run => run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file)))).map(({ file }) => file);
const report = 'reviews/w6-dialog626-spreadsheet624-2610.md';
const entry = { id: 'W5-2610-W6-DIALOG-SPREADSHEET', disposition: 'ACCEPTED_BOUNDED_EVIDENCE', report,
  requests: ['W6-W5-2530-CANCEL-EMITTER-626', 'W6-SPREADSHEET-SNAPSHOT-624'],
  dialog: { run_id: dialog.run_id, artifact: dialog.artifact, separate_counts: [4, 15], original_w5: original,
    covered: 'Error/false emitter failures wait held original remove; successful cleanup preserves exact primary, failed cleanup aggregates emitter then cleanup; one removal/emission, listener gone and repeated terminal does not repeat work. Original W5 counterexample unchanged, redirected only to frozen626 modules, now1/1. Original frozen6170/1 retained. SDK/wire/original15 separate.',
    remaining: 'Only four direct cancellation scenes plus original emitter-success1. No all66/70 independent rerun. Permanent I/O, false owner release, uncertain put commit, same-ID external replacement and crash remain outside review.',
    files: dialog.comparisons.length, current_drift: currentDrift(dialog) },
  spreadsheet: { run_id: sheet.run_id, artifact: sheet.artifact, separate_counts: [10, 2, 2], original_skipped: 7,
    covered: 'Prepared bytes reused for parallel per-sheet extraction after source replacement/deletion and interactive direct/fallback parsing after path replacement. Six prior publication/refresh controls retained once in10. Real ExcelJS/JSZip direct and namespace fallback preserve original value/formula result/hidden state/merge/input bytes. Separate original XML2/2 with7 skipped.',
    remaining: 'AST-selected functions and controlled I/O for race schedule; actual libraries only for two byte-load compatibility scenes. No LibreOffice/native rendering, cache-generation publication versus earlier writers, PDF invalidation, cross-process/crash/all-ZIP acceptance. Current source drift explicitly excludes active-source acceptance.',
    files: sheet.comparisons.length, current_drift: currentDrift(sheet), test_relations: relations },
  preservation,
  runner_setup_failure: { candidate: join(artifacts, 'W5/r1710-frozen624-a'), exit_code: 1, tests_executed: 0,
    cause: 'Wrong spreadsheet-snapshot620.log basename; actual author ledger uses spreadsheet-interactive-red620.log. Copier stopped before candidate/runner receipt, directory retained. Corrected source log name and used fresh b, not overwritten a.' },
  counting: 'Three bounded repair groups43 to46 (cancel1, spreadsheet2). Shared regressions and parser/original commands do not create extra groups. W5 selected greens300 and historical41 first-red assertions/31 W5 findings unchanged; separate cross-owner finding now bounded repair verified.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, w5_green_red_recount: false };
const dispositionFile = join(base, 'reviews/w6-dialog-cancel-emitter-2530-disposition-2610.json');
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, rows) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(dispositionFile, JSON.stringify({ finding: 'W5-2530-W6-CANCEL-EMITTER-DRAIN', previous: 'OPEN_CONFIRMED',
  disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR', owner: 'W6', frozen: dialog.source, original_red_preserved: true,
  original_test_unchanged: true, original_green: original.artifact, expanded_count: 4, sdk_original_count: 15, report,
  whole_clause_pass: false }, null, 2));
add(join(base, report), '# W5 Frozen Dialog And Spreadsheet Review 2610\n\nACCEPTED_BOUNDED_EVIDENCE for626 cancel repair and two623/624 prepared-package repairs.\n\nDialog separate4/4 and15/15; exact unchanged W5 test separately1/1 on frozen626 via URL resolver. W5 frozen6170/1 untouched. ' + entry.dialog.covered + '\n\n' + entry.dialog.remaining + '\n\nSpreadsheet separate10/10, real parser2/2, original XML2/2 with7 skipped. ' + entry.spreadsheet.covered + '\n\n' + entry.spreadsheet.remaining + '\n\nCopied files dialog791/spreadsheet788 equal their frozen candidates; five spreadsheet retained-test relations verified and production624 equals626. Current drift dialog: ' + entry.dialog.current_drift.join(', ') + '. Spreadsheet: ' + entry.spreadsheet.current_drift.join(', ') + '.\n\nCopier624-a failed before tests because wrong historical620 log name; corrected from authoritative run ledger and fresh624-b succeeded. All six red/setup logs preserve bytes/mtime including W6 initial SDK import failure626 and spreadsheet fixture620/622; no original evidence deleted.\n\n' + entry.counting + '\n\nGoal active; no production edit, real call, shared build/dependency change or cross-chat message.\n');
const runsFile = join(base, 'runs.jsonl');
for (const run of [dialog, sheet]) {
  const before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
  run.independent_disposition = entry.disposition; run.review_report = report; replace(runsFile, before, JSON.stringify(run));
}
// The appended original run shares the final sheet line, so include it in that replacement.
const sheetBefore = read(runsFile).trimEnd().split('\n').at(-1); assert.equal(JSON.parse(sheetBefore).run_id, sheet.run_id);
const sheetAfter = JSON.stringify(sheet);
patch = patch.replace('+' + sheetAfter + '\n', '+' + sheetAfter + '\n+' + JSON.stringify(original) + '\n');
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, status: entry.disposition, source_requests: entry.requests,
  report, bounded_w6_groups: 46, cross_chat_message_sent: false, whole_clause_pass: false },
{ request_id: 'W5-2530-W6-CANCEL-EMITTER-DRAIN-DISPOSITION-2610', responds_to: 'W5-2530-W6-CANCEL-EMITTER-DRAIN',
  status: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR', report, original_red_preserved: true, original_test_unchanged: true, cross_chat_message_sent: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], report, accepted_bounded_w6_groups: 46,
  unique_selected_green_names: 300, separate_cross_owner_repair_verified: true, whole_clause_pass: false }]);
const update = 'Checkpoint2610: W6 cancellation626 independently verified bounded4/4 plus separate SDK/original15/15; unchanged original W5 counterexample1/1 via frozen626 URL resolution,6170/1 retained. Separate cross-owner finding now INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR. Spreadsheet prepared-package two repairs624 bounded10/10 plus real parser2/2 and original XML2/2/7skips; copied791/788 files equal frozen/five test relations/six historical logs preserved. Initial624-a copier wrong620 basename stopped before tests, corrected fresh b retained. W6 groups43 to46; W5 greens300/historical41 reds/31 W5 findings unchanged. Current spreadsheet source drift excluded; goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(dialogRoot, 'validation-2610.json'), JSON.stringify({ exit_code: 0, dialog_counts: [4, 15], original_w5_count: 1,
  spreadsheet_counts: [10, 2, 2], skipped_original: 7, frozen_file_counts: [791, 788], retained_test_relations: 5,
  original_logs_preserved: preservation.length, bounded_w6_groups: 46, unique_selected_green_names: 300, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ groups: 46, selected: 300, preservation: preservation.length, original_w5_green: 1 }));
