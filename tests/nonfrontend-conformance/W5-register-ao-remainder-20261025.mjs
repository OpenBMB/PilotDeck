import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const rows = file => read(file).trimEnd().split('\n').map(JSON.parse);
const migrationReport = 'reviews/ao-migration-input-20261025.md';
const eventReport = 'reviews/ao-public-partial-event-20261025.md';
const tuiReport = 'reviews/w6-tui-original-reuse-20261025.md';
const names = ['ao-migration-input-20261025', 'ao-public-partial-event-20261025',
  'ao-public-partial-event-20261025-b', 'ao-public-partial-event-20261025-c', 'ao-public-partial-event-20261025-d'];
const runs = names.map((name, index) => {
  const receipt = join(artifacts, 'W5', name, 'receipt.json'), row = JSON.parse(read(receipt));
  assert.equal(row.exit_code, index === 0 || index === 4 ? 0 : 1);
  assert.equal(row.signal, null); assert.deepEqual(row.drift, []);
  assert.equal(row.focused_types.diagnostics, 0);
  assert.equal(row.counts.tests, index === 0 ? 2 : 1);
  assert.equal(row.counts.pass, index === 0 ? 2 : index === 4 ? 1 : 0);
  assert.equal(row.counts.cancelled, 0); assert.equal(row.counts.skipped, 0);
  if (index === 0 || index === 4) {
    const manifest = JSON.parse(read(row.candidate));
    for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(row.cwd, file))), file);
  }
  return { ...row, receipt, review_report: index === 0 ? migrationReport : eventReport,
    classification: index === 0 ? 'AUTHOR_BOUNDED_MIGRATION_INPUT_DISCRIMINATOR'
      : index === 1 ? 'SETUP_RUNTIME_MJS_DEPENDENCY_MISSING_NO_ASSERTION'
      : index === 2 ? 'FIXTURE_PARENT_CHILD_RUN_ID_EXPECTATION'
      : index === 3 ? 'FIXTURE_PRE_POST_APPLY_MTIME_EXPECTATION'
      : 'AUTHOR_BOUNDED_PUBLIC_NATIVE_PARTIAL_EVENT_GAP_CHARACTERIZATION' };
});
const source = 'src/adapters/channel/tui/app/TuiApp.tsx';
const fixture = 'tests/nonfrontend-conformance/W6-remediation-tui-session-generation.spec.mjs';
const extract = text => {
  const start = text.indexOf('  const switchToSession = useCallback(');
  const end = text.indexOf('  const openToolOutput = useCallback(', start);
  assert.ok(start >= 0 && end > start); return text.slice(start, end);
};
const comparisons = ['W6/remediation/repair04', 'W5/private-review-5000/defect-review-1209-candidate'].map(root => {
  const snapshot = join(artifacts, root);
  assert.equal(extract(read(join(cwd, source))), extract(read(join(snapshot, source))));
  assert.ok(readFileSync(join(cwd, fixture)).equals(readFileSync(join(snapshot, fixture))));
  assert.notEqual(read(join(cwd, source)), read(join(snapshot, source)));
  return { snapshot, selected_switch_callback_equal: true, whole_fixture_equal: true, whole_source_equal: false };
});
const tuiLog = join(artifacts, 'W5/private-review-5000/defect-review-1209-final-node.log');
const assertions = ['retired session history success cannot overwrite current session',
  'retired session history failure cannot overwrite current session', 'sequential session history still projects the selected original result'];
for (const name of assertions) assert.ok(read(tuiLog).includes(' - ' + name));
const sourceLines = read(join(cwd, source)).split('\n');
const anchors = ['const sessionSwitchGeneration = useRef(0);', 'const generation = ++sessionSwitchGeneration.current;',
  'const generation = sessionSwitchGeneration.current;'].map(text => ({ text, line: sourceLines.findIndex(line => line.includes(text)) + 1 }));
for (const anchor of anchors) assert.ok(anchor.line > 0);
let patch = '*** Begin Patch\n';
function add(file, text) { const path = join(base, file); assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, items) { const path = join(base, file), last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + items.map(JSON.stringify).join('\n')); }
add(migrationReport, `# AO Migration Input Discriminator

Frozen2/2 exit0,19 inputs drift0,strict0/211. Receipt:${runs[0].receipt}. Missing plan-index ENOENT creates one original legacy cycle with empty planIds,retains parent/workspace/metadata,moves state linkage,and never creates a plan file. Cold retry returns undefined,one cycle;state/cycle/workspace bytes and mtime unchanged. Missing or future plan status each rejects twice before any cycle creation or linkage write,preserving all original bytes/mtime. Error cause explicitly names Unsupported Always-On plan status.

Correction to ao-migration-runtime-20261024:the original0503 red writes its plan index but omits plan.status. ENOENT in that log belongs to the absent cycle index,not the plan index. DiscoveryPlanStore.readIndex raises its generic JSON error wrapping unsupported status. Original2/3 log/test remains unchanged. This new discriminator establishes current behavior;it does not decide whether historical statusless legacy plans require compatibility migration. Existing valid-status2120 migration/create1/1 and exact R59 independently bounded result are reused,not rerun.

Concrete WorkCycleStore migration only. Current AlwaysOnRuntime.start delegates scheduler.start,which restores dormancy;WorkCycleStorePort omits migrateFromLegacy and no production caller was found in the inspected src call sites. Public runtime ensureActiveWorkCycle legacy fallback2060 is separate and already receipted. This does not establish startup migration,AO cross-process ownership,multi-file atomicity or power-loss durability. Windows USER_EXCLUDED_NOT_TESTED;no production edit;whole_clause_pass=false.
`);
add('reviews/ao-migration-input-20261025.json', JSON.stringify({ run: runs[0], old_red_preserved: true,
  historical_statusless_plan_compatibility: 'OWNER_DECISION_NOT_INVENTED', production_writes: 0, whole_clause_pass: false }, null, 2));
add(eventReport, `# Public AO Native Partial Event Gap

Final-d1/1 exit0,834 frozen inputs drift0,strict0/1364. Receipt:${runs[4].receipt}. Actual standalone public apply uses native stores. Exact events-file append interception writes an unterminated prefix for apply_started then throws EIO;Gateway terminal delivery waits for that physical prefix write. Production Fire logs/swallow refusal,then apply_completed native append resolves. Public apply and stop resolve successfully,one child Gateway submit and one close,cycle returns active with original bytes,override/lock absent.

Raw file is exactly damaged prefix plus acknowledged completion JSON and newline. Two cold event reads return empty without changing bytes/mtime. Actual authorized shared query returns one memory/process_local confirmed record with memory_history_process_local and no downstream_failed. Query/read do not replay append or Gateway effects. The phase events share parent runId;the Gateway child is parent.apply. Native cycle is intentionally rewritten for uncertainty claim/settlement;only post-settlement repeated reads preserve its mtime.

This extends4490 direct-store partial-tail characterization and3620 whole-append refusal into a single public/native/query path. It proves the missing readable completion and missing native-append gap signal in this controlled scene,not that confirmed denotes durable persistence. Existing event acknowledgement/query-gap contract remains owner work;no new canonical defect ID or67/1096 recount.

Retained attempts:a fails before assertions because sparse TS capture omits runtime knowledgeCoreOperations.mjs;strict0 does not prove JS runtime closure. b reaches public settlement but fixture confuses parent and .apply child identity. c corrects identity but wrongly requires pre/post apply cycle mtime equality,despite intended claim/settlement writes. d retains exact event/public/query assertions with child suffix and post-settlement mtime checks. No production change;all receipts retained. Exact local fs fault injection,not actual disk failure/crash/provider effect,durable shared source or physical Session release. Windows excluded;whole_clause_pass=false.
`);
add('reviews/ao-public-partial-event-20261025.json', JSON.stringify({ runs: runs.slice(1),
  disposition: 'PUBLIC_NATIVE_ACKNOWLEDGED_EVENT_UNREADABLE_CHARACTERIZATION', canonical_defect_added: false,
  production_writes: 0, whole_clause_pass: false }, null, 2));
add(tuiReport, `# TUI Original History Counterexample Reuse

Current switchToSession callback and original entire fixture exactly equal repair04 and private1209. Whole TuiApp source differs;comparison is limited to the fixture-extracted callback. Reuse1209 three exact assertions:retired A success,retired A failure after B history settlement,and normal sequential selection. Log:${tuiLog}. No new behavior runner or duplicate original-review count.

Independent source reading confirms generation increments before selection,then is checked after resume,after read,and in catch before publication. The fixture executes transpiled callback in VM with useCallback identity and synchronous setState;resume always resolves immediately. Thus it covers delayed history success/failure and sequential projection,not stale resume rejection,React deferred updater scheduling,real terminal/network or resource cleanup.

The whole-file delta is in handleSubmit:captures generation/session key before command await,guards command error,user message,stream event and stream error state publication,and sends original captured session key. It is outside the original extracted callback and is not converted into three-test coverage. Existing broader TUI submission evidence,if any,remains separate. No actionable new issue in the selected original region,no W6/production writes,QQ/HTTP avoided,Windows excluded;whole_clause_pass=false.
`);
add('reviews/w6-tui-original-reuse-20261025.json', JSON.stringify({ comparisons, anchors, reused_assertions: assertions,
  log: tuiLog, new_behavior_runs: 0, w6_writes: 0, whole_clause_pass: false }, null, 2));
const oldReport = join(base, 'reviews/ao-migration-runtime-20261024.md');
const oldFirst = read(oldReport).split('\n')[0];
replace(oldReport, oldFirst, oldFirst + '\n\n2026-10-25 correction:the failed fixture has an existing plan index with missing plan.status;the old ENOENT attribution below is incorrect. Original log/test retained. See ao-migration-input-20261025.md for frozen2/2 missing-index versus invalid-status discriminator and exact limits.');
append('runs.jsonl', runs);
append('coordination-requests.jsonl', [
  { request_id: 'W5-AO-MIGRATION-INPUT-20261025', report: migrationReport, status: 'BOUNDED_INPUT_DISCRIMINATOR_OLD_ATTRIBUTION_CORRECTED', whole_clause_pass: false },
  { request_id: 'W5-AO-PUBLIC-PARTIAL-EVENT-20261025', report: eventReport, status: 'NATIVE_EVENT_GAP_CONTRACT_REMAINS', request: 'Consume public/native/query missing acknowledged completion evidence alongside4490/3620;define durable acknowledgement/query-gap policy before repair acceptance.', whole_clause_pass: false },
  { request_id: 'W5-W6-TUI-ORIGINAL-REUSE-20261025', report: tuiReport, status: 'SELECTED_ORIGINAL_CALLBACK_REUSE_WHOLE_FILE_DIFF_SEPARATE', whole_clause_pass: false },
]);
const clausesPath = join(base, 'clauses.jsonl');
for (const line of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['always-on/STORE/BEHAVIOR', 'always-on/TYPES/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.migration_input_discriminator_20261025 = { report: migrationReport, receipt: runs[0].receipt, whole_clause_pass: false };
  } else if (['always-on/CALL/BEHAVIOR', 'always-on/OBS/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR',
    'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.public_native_event_gap_20261025 = { report: eventReport, receipt: runs[4].receipt, whole_clause_pass: false };
  } else continue;
  replace(clausesPath, line, JSON.stringify(row));
}
assert.equal(rows(join(base, 'runs.jsonl')).length, 848);
assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 352);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 AO remainder checkpoint:migration discriminator2/2 strict0/211 drift0 corrects old statusless-fixture attribution;public native partial event final-d1/1 strict0/1364 drift0 shows acknowledged completion unreadable with live process_local confirmed,no native gap. Initial setup/identity/mtime fixture failures retained. TUI original callback+fixture equal two frozen roots,prior3 assertions reused;whole-source submit delta separate.853 runs/355 queue/71 raw defects/531 clauses;CR13 current0/2 retained;original67/1096;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
