import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8');
const started_at = new Date().toISOString();
const configs = [
  { group: '575', request: 'W6-MODULE-UNKNOWN-SOP-PUBLICATION-575', counts: [12, 22], skips: 8,
    production: ['ui/server/routes/modules.js', 'ui/server/knowledge-request-outcome.js'],
    profile: 'Six legacy Knowledge route assertions execute original AST handler and outcome helpers with controlled transport. Admitted write lost/missing/uncorrelated/nonboolean responses remain RESULT_UNKNOWN with automaticReplay false; preflight/preabort dispatch zero, reads and correlated owner refusal/success retain semantics. Six SOP assertions execute original route/writer against W5 native files: partial write/rename failure preserves old publication and runtime availability, success preserves mode, symlink target and link remain, exclusive collision retains unowned bytes, primary plus cleanup errors retain exact identity. Unchanged original modules wrapper runs22 assertions with8 skipped, isolates child temp/home and verifies empty root.',
    limits: 'No actual owner business confirmation, remote provider, full native public streams, cross-process lost-update prevention, read-to-realpath namespace race, directory durability, crash or Windows acceptance. Historical571/574 lacked the final child-temp wrapper and remain excluded; original569/573 red logs retained. SOP cleanup failure intentionally aggregates and may retain owned residue, which fixture finally removes. Client transport uncertainty does not guarantee exactly-once execution.' },
  { group: '578', request: 'W6-SPREADSHEET-PUBLICATION-FACETS-578', counts: [6, 2], skips: 7,
    production: ['ui/server/services/spreadsheetPreview.js'],
    profile: 'Two original AST publication functions run native W5 file operations with controlled converter/ZIP dependencies. Rename refusal preserves published bytes and exact primary Error, removes owned candidate, retry succeeds; cleanup refusal logs exact cause while preserving primary rejection, and EEXIST leaves unowned bytes unchanged without rename. Four retained refresh assertions cover old admitted reader, failed forced refresh preserving publication, cache hit and overlapping refresh lock, and original native conversion publication/failed conversion workspace cleanup. Original XML2 assertions pass with7 skipped and converter/integrity guards. Cache fixture returns an opaque constant; no digest computed.',
    limits: 'Method-bounded evidence only. Sheets invalidation outside sheet lock, read-generation coherence, source-stat race, other-process namespace replacement, crash durability, native Windows and actual workbook/LibreOffice profiles remain unproved. Cleanup failure intentionally retains residue with diagnostics. Nine W6 facet rows are author mappings and are not blanket independently accepted by this two-function review.' },
];
const receipts = configs.map(({ group }) => JSON.parse(read(join(artifacts, 'r1710-frozen' + group + '-a/receipt.json'))));
const runsFile = join(base, 'runs.jsonl'), oldRuns = read(runsFile).trimEnd().split('\n');
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.ok(!existsSync(file), file);
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
    + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
const entries = [];
for (const [index, config] of configs.entries()) {
  const run = receipts[index];
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.executions.map(item => item.exit_code), [0, 0]);
  assert.equal(run.executions[0].passing.length, config.counts[0]);
  assert.match(read(run.executions[1].artifact), new RegExp('Tests\\s+' + config.counts[1] + ' passed \\| ' + config.skips + ' skipped'));
  for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  for (const file of config.production) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.source, file))), file);
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
  const report = 'reviews/w6-frozen-' + config.group + '-2310.md';
  const entry = { request: config.request, run_ids: [run.run_id], counts: config.counts, original_skips: config.skips,
    disposition: 'ACCEPTED_BOUNDED_EVIDENCE', report, profile: config.profile, limits: config.limits,
    capture: { files: run.comparisons.length, current_drift: run.comparisons.filter(item => !item.current_equal).map(item => item.file),
      source: run.source, receipt: run.artifact }, production_current_equal: config.production,
    whole_clause_pass: false, current_whole_dependency_closure_accepted: false, w5_green_red_recount: false };
  entries.push(entry);
  add(join(base, report), '# W5 Independent Frozen' + config.group + ' Review\n\nACCEPTED_BOUNDED_EVIDENCE for '
    + config.request + '. Serial counts ' + config.counts.join('/') + ', original skips ' + config.skips + '.\n\n'
    + config.profile + '\n\n' + config.limits + '\n\nCaptured/current differences: '
    + entry.capture.current_drift.join(', ') + '. Reviewed production roots remain equal. All captured files equal frozen author source; original red bytes and mtimes retained. W6 read-only; new files and native operations W5-only. No whole-clause/current full closure acceptance, selected-green/red recount, cross-chat send or goal completion.\n');
  add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
  const before = oldRuns.find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
  run.independent_disposition = entry.disposition; run.review_report = report;
  replace(runsFile, before, JSON.stringify(run));
}
const update = 'Checkpoint2310: PT01 validation2300 passed2/5/2 and types0; validator unimported-context mistake corrected without changing frozen tests. Nine known repairs remain FIXED_PENDING_REVIEW awaiting W4. W6 frozen575 independently accepted bounded12/22 (8 skipped), frozen5786/2 (7 skipped); originals569/573/576 reds retained. All captured813/785 files equal frozen source; three shared current drifts explicitly excluded from complete closure acceptance. Reviewed module/outcome/spreadsheet production roots equal current. Bounded W6 groups33 to35; selected greens264/historical first reds41/findings31 unchanged. No repeat554/544. Catalog original3/boundaries4 remains unbound, next local evidence step. Goal active; no parent/current full closure/repair self acceptance.';
for (const file of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md',
  'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const path = join(base, file), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update);
}
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
replace(coordination, last, last + '\n' + entries.map(entry => JSON.stringify({ request_id: 'W5-2310-FROZEN' + entry.request.slice(-3) + '-RECEIPT',
  source_request: entry.request, status: entry.disposition, run_ids: entry.run_ids, report: entry.report,
  counts: entry.counts, cross_chat_message_sent: false, original_reds_preserved: true, whole_clause_pass: false })).join('\n'));
const changes = join(base, 'changes.jsonl'), lastChange = read(changes).trimEnd().split('\n').at(-1);
replace(changes, lastChange, lastChange + '\n' + JSON.stringify({ id: 'W5-2310-frozen575-578-review', author: 'W5', production: [],
  reports: entries.map(entry => entry.report), accepted_bounded_w6_groups: 35, w5_selected_green_names: 264, whole_clause_pass: false }));
const validation = { run_id: 'W5-2310-frozen575-578-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  frozen_files_verified: receipts.map(run => run.comparisons.length), counts: configs.map(item => item.counts),
  original_skips: configs.map(item => item.skips), original_reds_bytes_mtimes_preserved: true,
  accepted_bounded_w6_groups: 35, w5_selected_green_names: 264, historical_first_red_assertions: 41, findings: 31,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(receipts[1].cwd, 'validation-2310.json'), JSON.stringify(validation, null, 2) + '\n');
patch += '*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
