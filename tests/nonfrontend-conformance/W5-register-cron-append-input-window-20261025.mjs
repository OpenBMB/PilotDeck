import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1036); assert.equal(rows('coordination-requests.jsonl').length, 501);
const groups = ['a', 'b'].map(suffix => {
  const dir = join(artifacts, 'r3300-cron-append-input-window-20261025-' + suffix), receipt = join(dir, 'receipt.json');
  const run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
  assert.equal(files.length, 14); assert.equal(run.exit_code, suffix === 'a' ? 1 : 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  const drift = files.filter(file => !readFileSync(join(dir, file)).equals(readFileSync(join(root, file))));
  assert.deepEqual(drift, suffix === 'a' ? ['tests/nonfrontend-conformance/W5-cron-append-input-window-20261025.spec.ts'] : []);
  return { suffix, run, receipt, types, captured_inputs: files.length, current_drift: drift };
});
const report = 'reviews/cron-append-input-window-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_NATIVE_CRON_APPEND_INPUT_LOCK_WINDOW_CHARACTERIZATION', groups,
  covered: 'Hold original withCronStoreLock operation under native SQLite lock;two original public appends from distinct store instances pass actual realpath admission and remain queued with no destination file. Mutate caller history identity/project/outcome/nested error and Gateway event runId/text,release original lock. Durable history equals later caller object;cold list normalizes same late identity. Event file and outer envelope retain original-parent while nested event has late-parent/text. Native lock reacquisition succeeds;queries/reacquisition preserve destination bytes/ns mtime and no late-parent event file is created.',
  source: 'CronTaskStore.appendRun at86 and appendRunEvent at120 serialize captured object references only inside withCronStoreLock callbacks,after async mkdir/realpath/tail/SQLite acquisition. Primitive runId remains captured for event path/envelope. Cross-process lock serialization prevents overlapping participating storage mutations but does not snapshot caller data at invocation. Existing CronFire creates history literals and accepts Gateway events;normal retained-event mutation is not established here.',
  fixture_failure: 'First-a0/1 strict0/1340 persisted late values correctly but cold deep equality omitted finishedAt:undefined added by original normalizeRun. Only that assertion changed;original frozen source/log/receipt retained,not a product defect. Final-b1/1 strict0/1340 reaches lock-reacquisition and byte/ns-mtime checks;14 inputs current-equal. No production delta.',
  distinction: 'AO append-input group gates mkdir without Cron lock. This group exercises original native Cron lock queue;one named case contains two append operations. Existing multiwriter expectedRevision and R57/R58/R59 receipts retained without rerun or added CAS acceptance.',
  limits: 'One local process/native filesystem with real in-process SQLite writer held;no independent-process CAS extension,actual CronFire event mutation,Gateway/wire mutation/foreign authority bypass,business dispatch,crash/power-loss or durable event receipt guarantee. Native append input snapshot/ownership policy pending;no new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Cron Native Append Input Lock Window\n\n' + [result.status, result.covered, result.source, result.fixture_failure, result.distinction, result.limits,
  '1038 runs/502 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
const runFile = join(base, 'runs.jsonl'), runLast = read(runFile).trimEnd().split('\n').at(-1);
replace(runFile, runLast, runLast + '\n' + groups.map(group => JSON.stringify({ ...group.run, receipt: group.receipt, focused_types: group.types,
  review_report: report, fixture_failure: group.suffix === 'a' ? 'COLD_NORMALIZER_OPTIONAL_UNDEFINED_ASSERTION' : undefined })).join('\n'));
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-CRON-APPEND-INPUT-WINDOW-20261025', report,
  status: result.status, owner_disposition: 'NATIVE_APPEND_INPUT_SNAPSHOT_OWNERSHIP_POLICY_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['cron/CALL/BOUNDARY', 'cron/UNI-03/BEHAVIOR', 'cron/UNI-05/BEHAVIOR', 'cron/CODE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_append_input_window_20261025 = { report, receipts: groups.map(g => g.receipt), status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Cron native append final1/1 strict0/1340:actual queued lock serializes late caller history/event,outer event identity/path stays original;lock recovery and bytes/ns mtime stable.First0/1 fixture normalizer mismatch retained.1038 runs/502 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1038, coordination: 502, captured_inputs: 14, linked }));
