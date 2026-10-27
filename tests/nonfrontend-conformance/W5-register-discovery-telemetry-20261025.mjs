import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
const cronReceipt = join(artifacts, 'W5/cron-manager-discovery-start-20261025/receipt.json');
const cron = json(cronReceipt);
assert.equal(cron.exit_code, 0); assert.deepEqual(cron.drift, []);
assert.deepEqual(cron.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(cron.focused_types.diagnostics, 0);
const cronManifest = json(cron.candidate);
for (const file of cronManifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(cron.cwd, file))), file);
const telemetryRoot = join(artifacts, 'W5/private-telemetry-storage-20261025');
const telemetry = json(join(telemetryRoot, 'serial-receipt.json')).receipts;
for (const run of telemetry) {
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
  const manifest = json(run.candidate);
  for (const file of manifest.files) assert.ok(readFileSync(join(manifest.source, file)).equals(readFileSync(join(manifest.candidate, file))), file);
  for (const item of run.original_paths) assert.equal(statSync(item.file).mtimeMs, item.mtime);
}
const oldRoot = join(artifacts, 'W5/r3300-storage-boundaries-a'), old = json(join(oldRoot, 'receipt.json'));
assert.equal(old.exit_code, 0); assert.equal(old.counts.pass, 3);
const oldFiles = json(old.candidate).files;
const oldChanged = oldFiles.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(oldRoot, file))));
const discoverySelected = ['tests/nonfrontend-conformance/W5-automation-storage-boundaries-3300.spec.ts', 'src/cron/storage/CronPaths.ts'];
for (const file of discoverySelected) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(oldRoot, file))), file);
const provider = 'src/cron/runtime/CronProjectStorageProvider.ts';
const oldProvider = read(join(oldRoot, provider)), currentProvider = read(join(root, provider));
assert.equal(oldProvider.replace('>;\n\nexport type CronProjectStorageProviderInput', '> & Partial<Pick<CronTaskStore, "withTaskExecutionLock">>;\n\nexport type CronProjectStorageProviderInput'), currentProvider);
assert.equal(oldProvider.slice(oldProvider.indexOf('export function createNativeCronProjectStorageProvider')), currentProvider.slice(currentProvider.indexOf('export function createNativeCronProjectStorageProvider')));
const reports = ['reviews/cron-manager-discovery-start-20261025.md', 'reviews/w6-telemetry-storage-independent-20261025.md'];
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
  + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, reports[0].replace('.md', '.json')), JSON.stringify({ status: 'AUTHOR_EXECUTED_BOUNDED_STARTUP_CHARACTERIZATION',
  receipt: cronReceipt, run: cron, reuse: { receipt: join(oldRoot, 'receipt.json'), captured_files: oldFiles.length,
    selected_equal: discoverySelected, provider_runtime_body_equal: true, provider_only_change: 'Optional withTaskExecutionLock type declaration', changed_inputs: oldChanged, new_execution: false }, whole_clause_pass: false }, null, 2));
add(join(base, reports[0]), `# W5 Cron Manager Startup Discovery

AUTHOR_EXECUTED_BOUNDED_STARTUP_CHARACTERIZATION. Actual native history-only project and Manager with controlled provider boundary gates.2/2 exit0,fail/cancel/skip0,${cron.source_files} frozen inputs drift0;focused strict noEmit0/${cron.focused_types.sources}. Receipt:${cronReceipt}. Original Gateway effects0;all startup promises settle and manager stops in finally. No production change.

First assertion separately refuses migrateLegacy and listProjectKeys with original Error or undefined. Public start preserves exact reason without constructing/registering a project. Fresh unscoped query remains empty. Explicit same-manager retry executes original native migration and discovery,activates one original project once,retains original normalized history,and writes expected .cwd/migration-v1 metadata. Only pre-migration refusal asserts history bytes/mtime unchanged;successful migration may rewrite the file. No arbitrary rollback or new automatic retry policy.

Second assertion holds migration before original native operation. Manager.stop returns while original start remains pending;cached stop and late start/scoped-query refusal hold. Releasing success executes native migration after stop has returned,writes its completion marker,then enumeration occurs and project acquisition rejects draining;create/record/runtime activation remain0. Error and undefined release retain exact original reasons without enumeration or input mutation. No .cwd is created and no Gateway effect occurs. This is a bounded startup-drain contract observation,not a passed claim that stop waits all startup work. Current drain tracks per-project starting attempts but not migration/enumeration promises. Owner must decide required completion contract before repair or defect classification;no physical cancellation,process shutdown or lost-update claim.

Exact reuse:old3300 (${join(oldRoot, 'receipt.json')}) already executed native task/history/marker sorted union with unchanged bytes/mtime,EISDIR marker refusal,and history-only manager startup. Original fixture/paths remain equal;provider differs only by optional withTaskExecutionLock type declaration and its entire factory/discovery runtime body is equal. ${oldChanged.length}/${oldFiles.length} old full-closure inputs differ,listed in JSON. No new union/startup discovery acceptance is inferred for the whole graph;new retry test independently covers current native successful path. Historical3220 pending proposal is superseded by existing3310,not newly implemented here.

0830 four original assertions already cover retained project registration/activation retry,concurrent queries and stop during registration. Later manager-registration-20261025 adds undefined/native history detail but overlaps that behavior;not a newly unique principle.0715 covers stop while enumeration is held. New selected addition is refusal/retry across pre-project discovery phases plus actual migration side effects after stop. Bindings:cron/MAN/BEHAVIOR,cron/CALL/BOUNDARY,cron/LIFE/BEHAVIOR,cron/PERSIST/BOUNDARY. No whole-clause acceptance;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const channelFrozen = join(artifacts, 'W6/remediation/channel-telemetry-ownership-20261025/PilotDeck');
const atomicManifest = json(telemetry[1].candidate);
const senderCorrespondence = atomicManifest.files.filter(file => file.startsWith('src/')).map(file => ({ file,
  equals_ownership_candidate: readFileSync(join(channelFrozen, file)).equals(readFileSync(join(atomicManifest.source, file))) }));
assert.ok(senderCorrespondence.every(item => item.equals_ownership_candidate));
add(join(base, reports[1].replace('.md', '.json')), JSON.stringify({ status: 'INDEPENDENT_BOUNDED_ORIGINAL_STORAGE_ASSERTIONS',
  receipts: telemetry.map((run, index) => ({ receipt: join(telemetryRoot, index === 0 ? 'persist-retry/receipt.json' : 'atomic-persist/receipt.json'), ...run })),
  senderCorrespondence, whole_clause_pass: false }, null, 2));
add(join(base, reports[1]), `# W5 Telemetry Storage Independent Review

INDEPENDENT_BOUNDED_ORIGINAL_STORAGE_ASSERTIONS. Two separate serial private executions:explicit persistence retry2/2 and queue replacement2/2,both exit0,fail/cancel/skip0. Each6 frozen inputs drift0;original red fixture equals fixed fixture. Author frozen source/receipts/logs and first-red source/fixture/receipts/logs retain bytes/mtime. Receipts:${join(telemetryRoot, 'persist-retry/receipt.json')} and ${join(telemetryRoot, 'atomic-persist/receipt.json')}. Private home/tmp/output/XDG,tsx cache disabled,free space above10GiB. No author/W6/production write.

Retry delta changes only sender.shutdown failed persistence completion caching and private persistQueue boolean result. Native parent-file EEXIST and directory-as-empty-queue removal failures fulfill best-effort first shutdown. Concurrent calls share exact promise,failed completion can be retried,and successful completion stays cached. After test-owner storage repair,explicit shutdown retries disk only,preserves original event/attempt1 and fresh sender restores1;late enqueue/setEnabled/flush cannot reopen HTTP/admission. One controlled failed fetch total. Empty removal retry has0 fetches and removes queue.

Replacement delta adds exclusive UUID temporary write and rename,with best-effort temporary cleanup. Real partial temporary write followed by injected ENOSPC and injected rename EACCES preserve exact prior queue bytes,remove temporary file and permit explicit disk-only retry. Fresh sender restores original/new envelopes at attempts2/0,HTTP0. First historical red really truncated original queue to19 bytes;second historical red had no rename call because old code wrote destination directly,not an actual failed native rename. Both original reds are retained rather than rerun.

No new unrelated controls executed. Earlier ownership timeout1/1 independently runs byte-equal sender/catchLog/types from the replacement candidate and remains separate evidence. Retry candidate precedes later replacement delta and is accepted only at its frozen boundary;replacement's2 assertions also verify explicit disk retry of write/rename failures. Author7/7,3/3 and12/12 controls/types are provenance,not new independent executions here.

First shutdown failure still logs and fulfills. GatewayTelemetryBundle caches disposal separately;no automatic host retry,version compatibility,receiver dedup,fsync/power-loss/crash,multiwriter,cleanup-refusal recovery or complete persistence contract accepted. Faults are injected operations on real local files,not physical full disk/deployed permissions. No TYPES authority or whole-facet/parent acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 868); assert.equal(rows('coordination-requests.jsonl').length, 371);
append('runs.jsonl', [{ ...cron, receipt: cronReceipt, review_report: reports[0], classification: 'AUTHOR_EXECUTED_BOUNDED_STARTUP_CHARACTERIZATION' },
  ...telemetry.map((run, index) => ({ ...run, receipt: join(telemetryRoot, index === 0 ? 'persist-retry/receipt.json' : 'atomic-persist/receipt.json'), review_report: reports[1] }))]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-CRON-MANAGER-DISCOVERY-START-20261025', status: 'AUTHOR_EXECUTED_BOUNDED_STARTUP_CHARACTERIZATION', report: reports[0],
    receipt: cronReceipt, owner_question: 'Does Manager.stop need to join pre-project migration/enumeration?Observed stop returns before held migration that can later write native metadata.', whole_clause_pass: false },
  { request_id: 'W5-W6-TELEMETRY-PERSIST-RETRY-REVIEW-20261025', reviewed_request: 'W6-TELEMETRY-PERSIST-RETRY-20261025',
    status: 'INDEPENDENT_BOUNDED_ORIGINAL_STORAGE_ASSERTIONS', report: reports[1], counts: telemetry[0].counts, whole_clause_pass: false },
  { request_id: 'W5-W6-TELEMETRY-ATOMIC-PERSIST-REVIEW-20261025', reviewed_request: 'W6-TELEMETRY-ATOMIC-PERSIST-20261025',
    status: 'INDEPENDENT_BOUNDED_ORIGINAL_STORAGE_ASSERTIONS', report: reports[1], counts: telemetry[1].counts, whole_clause_pass: false },
]);
const ids = ['cron/MAN/BEHAVIOR', 'cron/CALL/BOUNDARY', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BOUNDARY'];
const clausePath = join(base, 'clauses.jsonl'); let linked = 0;
for (const line of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(line); if (!ids.includes(row.subrequirement_id)) continue;
  row.manager_discovery_start_20261025 = { report: reports[0], receipt: cronReceipt,
    whole_clause_pass: false, original_remaining_preserved: true };
  replace(clausePath, line, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 discovery/storage checkpoint:Cron pre-project startup refusal/retry and stop characterization2/2 strict0/1358 drift0;stop returns before held migration and later native write,owner contract open. Old3300 native union/startup reused,0830 overlap explicit. W6 sender persistence retry2/2 and replacement2/2 independently bounded,reds/mtime preserved.871 runs/374 queue/71 raw defects/531 clauses;original67/1096;multiwriter required,CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
