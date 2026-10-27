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
const paths = ['554-a', '554-b', '544-a'].map(id => join(artifacts, 'r1710-frozen' + id));
const receipts = paths.map(root => JSON.parse(read(join(root, 'receipt.json'))));
assert.deepEqual(receipts.map(run => run.executions.map(item => item.exit_code)), [[0, 0, 1, 0], [0], [0, 0]]);
for (const run of receipts) {
  assert.deepEqual(run.drift, []);
  for (const { file } of run.comparisons) {
    assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(run.cwd, file))), file);
  }
  for (const item of run.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime);
  }
}
const log = (run, index) => read(run.executions[index].artifact);
assert.equal(receipts[0].executions[0].passing.length, 20);
assert.match(log(receipts[0], 0), /# tests 20\n# suites 0\n# pass 20\n# fail 0/);
assert.match(log(receipts[0], 1), /Tests\s+8 passed \| 49 skipped \(57\)/);
assert.match(log(receipts[0], 2), /Cannot find module '.\/catchLogging'/);
assert.match(log(receipts[0], 2), /Tests\s+no tests/);
assert.match(log(receipts[0], 3), /Tests\s+10 passed \(10\)/);
assert.match(log(receipts[1], 0), /Tests\s+11 passed \(11\)/);
assert.match(log(receipts[2], 0), /Tests\s+4 passed \| 1 skipped \(5\)/);
assert.match(log(receipts[2], 1), /Tests\s+5 passed \(5\)/);
assert.ok(receipts[0].comparisons.every(item => item.file !== 'apps/desktop/src/catchLogging.ts'));
assert.ok(receipts[1].comparisons.some(item => item.file === 'apps/desktop/src/catchLogging.ts'));
for (const file of ['ui/server/services/pilotdeckConfig.js', 'apps/desktop/src/updates.ts', 'ui/server/projects.js']) {
  assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(receipts[0].source, file))), file);
}
const configs = [
  { group: '554', request: 'W6-CONFIG-UPDATE-SEARCH-554', runs: receipts.slice(0, 2), counts: [20, 8, 11, 10],
    profile: 'Config7 uses original function closures, native W5 YAML/atomic replacement and controlled domain schema/opaque revision equality. Update6 uses full transpiled production statements with injected updater, verification and recovery; forbidden real payload operations are guarded. Search7 uses original functions and presentation code with controlled Gateway pages. Unchanged selected original config8 (49 skipped), desktop11 and full projects10 (including native second-page marker) pass in serial workers. Original wrappers verify native fixture cleanup.',
    limits: 'Initial W5 frozen554-a desktop entry could not load because the W5 copier omitted extensionless catchLogging.ts; zero desktop tests executed. That receipt remains exit1. Corrected copier adds extensionless candidates and frozen554-b executes only desktop11, without rerunning passed commands. Original545/548/551 reds and552 cross-VM assertion fixture retained. Cross-process config exclusion, async commit observers/durability, native Electron update/permanent pending recovery/event provenance/listener disposal, transcript search/catalog consistency/physical page cancellation are unproved. No actual payload/download/install/provider/config outside fixture or integrity computation.' },
  { group: '544', request: 'W6-REVIEW-LIFECYCLE-EVIDENCE-544', runs: [receipts[2]], counts: [4, 5],
    profile: 'Evidence only. Original queue4 (one title case skipped) and complete original lifecycle5 execute real SessionRouter/InProcessGateway/AgentSession/TurnRunner/metadata/transcript/project deletion with deterministic loop/title/Gateway/DB slots. Test-load AST adaptation asserts one shutdown and one delete call, awaits original shutdown, starts original deletion, observes target title abort, releases that exact held title and awaits deletion. Original assertion expressions remain unchanged. Target project stays absent while unrelated title writes remain usable; wrapper verifies native temporary root empty.',
    limits: 'Original543 fixture deadlocked because it released held title after deletion awaited title drain; timeout is preserved and excluded as a product defect. Full544 includes the same four queue cases, so4+5 is not nine unique assertions. No production repair, provider, external DB, permanently pending title deadline/cancellation policy, crash/cross-process or whole lifecycle acceptance.' },
];
const runsFile = join(base, 'runs.jsonl');
const originalRuns = read(runsFile).trimEnd().split('\n');
const entries = [];
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.ok(!existsSync(file), file);
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
    + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
for (const config of configs) {
  const report = 'reviews/w6-frozen-' + config.group + '-2250.md';
  const entry = { request: config.request, run_ids: config.runs.map(run => run.run_id), counts: config.counts,
    disposition: 'ACCEPTED_BOUNDED_EVIDENCE', report, profile: config.profile, limits: config.limits,
    captures: config.runs.map(run => ({ run_id: run.run_id, files: run.comparisons.length,
      current_drift: run.comparisons.filter(item => !item.current_equal).map(item => item.file),
      source: run.source, receipt: run.artifact })), whole_clause_pass: false,
    current_whole_dependency_closure_accepted: false, w5_green_red_recount: false };
  entries.push(entry);
  add(join(base, report), '# W5 Independent Frozen' + config.group + ' Review\n\nACCEPTED_BOUNDED_EVIDENCE for '
    + config.request + '. Serial selected counts ' + config.counts.join('/') + '.\n\n' + config.profile + '\n\n'
    + config.limits + '\n\nCaptured source/current differences: ' + entry.captures.map(item => item.run_id + ': '
      + item.current_drift.join(', ')).join('; ') + '. These are frozen-candidate results; no current complete closure acceptance. '
    + 'All captured files remain equal to frozen author source; original red logs retain bytes and mtimes. '
    + 'W6 read-only, new results W5-only. No W5 selected-green/red recount or parent acceptance.\n');
  add(join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
  for (const run of config.runs) {
    const before = originalRuns.find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
    run.independent_disposition = run.exit_code === 0 ? entry.disposition : 'PARTIAL_BOUNDED_EVIDENCE_WITH_COPIER_FAILURE';
    run.review_report = report;
    replace(runsFile, before, JSON.stringify(run));
  }
}
const update = 'Checkpoint2250: W6 frozen554 independently accepted bounded counts20/8/11/10 across554-a plus desktop-only554-b; initial copier missing extensionless import retained as exit1/no desktop tests. Frozen544 evidence accepted queue4/4 (one skipped) and full lifecycle5/5, with overlapping names not recounted. W6 accepted bounded groups31 to33; W5 unique selected-green252/historical first-red41/findings31 unchanged. Frozen/current differences explicit (554 two files;544 four), no current complete closure or parent acceptance. Eight local repairs remain FIXED_PENDING_REVIEW awaiting W4; PT01 remains W3 owner repair request. No new W4/PT01 response in owner coordination files. Goal active;2240 remains the production repair validation. Reports: reviews/w6-frozen-554-2250.md and reviews/w6-frozen-544-2250.md.';
for (const file of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md',
  'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const path = join(base, file), heading = read(path).split('\n')[0];
  replace(path, heading, heading + '\n\n' + update);
}
for (const entry of entries) {
  const row = { request_id: 'W5-2250-FROZEN' + entry.request.slice(-3) + '-RECEIPT', source_request: entry.request,
    status: entry.disposition, run_ids: entry.run_ids, counts: entry.counts, report: entry.report,
    cross_chat_message_sent: false, original_reds_preserved: true, whole_clause_pass: false };
  const path = join(base, 'coordination-requests.jsonl'), last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + JSON.stringify(row));
}
const changePath = join(base, 'changes.jsonl'), lastChange = read(changePath).trimEnd().split('\n').at(-1);
replace(changePath, lastChange, lastChange + '\n' + JSON.stringify({ id: 'W5-2250-frozen554-544-review',
  author: 'W5', production: [], reports: entries.map(entry => entry.report), accepted_bounded_w6_groups: 33,
  w5_selected_green_names: 252, whole_clause_pass: false }));
const validation = { run_id: 'W5-2250-frozen554-544-validation', started_at, finished_at: new Date().toISOString(),
  exit_code: 0, frozen_files_verified: receipts.map(run => run.comparisons.length),
  counts: configs.map(item => item.counts), original_reds_bytes_mtimes_preserved: true,
  original_skips_preserved: [49, 1], initial_w5_copier_failure_retained: true,
  accepted_bounded_w6_groups: 33, w5_selected_green_names: 252, historical_first_red_assertions: 41,
  findings: 31, whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(paths[1], 'validation-2250.json'), JSON.stringify(validation, null, 2) + '\n');
patch += '*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
