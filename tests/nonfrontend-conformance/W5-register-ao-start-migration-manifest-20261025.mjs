import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const dir = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-start-migration-manifest-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1033); assert.equal(rows('coordination-requests.jsonl').length, 497);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(rows('clauses.jsonl').length, 531);
const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json')), files = json(join(dir, 'candidate.json')).files;
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0); assert.equal(files.length, 542);
for (const file of files) assert.ok(readFileSync(join(dir, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-start-migration-manifest-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_PUBLIC_NATIVE_STARTUP_MIGRATION_DECLARATION_MISMATCH', run: { ...run, receipt }, focused_types: types, captured_inputs: files.length,
  covered: 'Two sequential newly constructed Runtime owners use default native AO storage and public bindAgentGateway/start/stop. Both expose lifecycle.ready=storage migration before scheduler;both start successfully without calling concrete migrateFromLegacy. Original valid legacy state and ready plan retain exact bytes/ns mtime,currentWorkspace,no activeWorkCycleId and no plan.workCycleId;cycle index and discovery lock remain absent. Explicit original native migration subsequently creates one cycle,links original plan and state,preserves count4/legacy parent. Gateway submit/abort/close effects0.',
  source: 'AlwaysOnRuntime.ts:179 declares migration readiness;start at306 delegates scheduler.start only. DiscoveryScheduler.start at51 restores dormancy via StateStore.read then schedules timer;maybeRestoreDormancy at270 has no migration. AlwaysOnProjectStorageProvider.ts:47 WorkCycleStorePort omits migrateFromLegacy;native factory at78 only constructs stores. Scoped src search finds migrateFromLegacy definition only. Existing public workspace ensureActiveWorkCycle2060 is a different later fallback.',
  distinction: 'Prior migration-input and state-overlap groups only established native migration behavior and source absence of startup caller. This adds executed public native start/stop and exact ready declaration correspondence,plus valid-input explicit-migration control. Prior successful runs reused separately,not rerun or recounted.',
  limits: 'One native local project,two sequential owners and controlled Gateway facade.60-minute timer stopped before dispatch;no actual discovery/workspace/business turn,concurrent process,external resource effect,migration crash/transaction or full assembly readiness acceptance. Owner must reconcile the declaration and intended startup migration contract;no new canonical defect or production repair. Windows USER_EXCLUDED_NOT_TESTED;independent review not dispatched.',
  checkpoint_validation: 'Pre-registration ledger parsed1033 runs/497 coordination/73 defects/531 clauses. Latest migration overlap final-b and selected-c each1/1 strict0/211,apply-history1/1 strict0/213,history merge2/2 strict0/208. Captured input counts14/14/16/12 match. Only overlap-b test file differs due later reverse-case addition;final-c and other final captures current-equal. Three registrars parse without reexecution;no behavior rerun for consistency.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Native Startup Migration Declaration\n\n' + [result.status, result.covered, result.source, result.distinction, result.limits, result.checkpoint_validation,
  '1/1 strict0/1369;542 captured inputs current-equal.1034 runs/498 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,cross-chat send or external effect.'
].join('\n\n') + '\n');
for (const [name, row] of [
  ['runs.jsonl', { ...run, receipt, focused_types: types, review_report: report }],
  ['coordination-requests.jsonl', { request_id: 'W5-AO-START-MIGRATION-MANIFEST-20261025', status: result.status, report,
    owner_disposition: 'STARTUP_MIGRATION_CONTRACT_AND_ASSEMBLY_DECLARATION_PENDING', independent_review: 'NOT_DISPATCHED', whole_clause_pass: false, cross_chat_message_sent: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/MAN/INVENTORY', 'always-on/MAN/BEHAVIOR', 'always-on/MAN/BOUNDARY', 'always-on/CODE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_start_migration_manifest_20261025 = { report, receipt, status: result.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO public native startup1/1 strict0/1369:two sequential owners advertise migration readiness but preserve legacy bytes/ns mtime,no migration calls;explicit native migration links same original plan/state.1034 runs/498 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1034, coordination: 498, captured_inputs: files.length, linked }));
