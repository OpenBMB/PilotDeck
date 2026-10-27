import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const equal = (a, b) => readFileSync(a).equals(readFileSync(b));
const receiptPath = join(artifacts, 'W5/private-original-permission-20261024/receipt.json');
const receipt = json(receiptPath), manifest = json(receipt.candidate);
assert.equal(receipt.exit_code, 0);
assert.deepEqual(receipt.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(receipt.current_drift, []); assert.deepEqual(receipt.drift, []);
assert.equal(receipt.source_files, 892); assert.equal(receipt.retained_author_paths_unchanged, 895);
const currentDrift = manifest.files.filter(file => !equal(join(receipt.cwd, file), join(cwd, file)));
assert.deepEqual(currentDrift, []);
assert.deepEqual(receipt.pending, { pendingAtFixtureEnd: [], pendingAfterDrain: [] });
assert.equal(receipt.trace.length, 256);
for (let i = 0; i < receipt.trace.length; i++) assert.equal(receipt.trace[i].order, i + 1);
const recovery = receipt.trace.findLast(e => e.operation.startsWith('registry.markOrphansInterrupted:') && e.event === 'resolve');
const remove = receipt.trace.findLast(e => e.operation.startsWith('fs.rm:') && e.event === 'enter');
assert.equal(recovery.order, 254); assert.equal(remove.order, 255); assert.deepEqual(remove.pending, []);
assert.equal(receipt.trace.at(-1).event, 'resolve'); assert.equal(existsSync(remove.path), false);
assert.equal(receipt.original_ENOTEMPTY_reproduced, false);
const fixture = read(join(receipt.cwd, 'tests/agent/runtime/B-remediation-permission-release.spec.ts'));
assert.ok(fixture.includes('Promise.race'));
const originalReport = 'reviews/w6-original-permission-independent-20261024';
const originalRecord = { id: 'W5-W6-ORIGINAL-PERMISSION-INDEPENDENT-20261024',
  status: 'INDEPENDENTLY_VERIFIED_BOUNDED_ORIGINAL_SCENARIO', findings: ['W4-U02'], receipt: receiptPath,
  counts: receipt.counts, copied_files: 892, author_manifest_files: 889, retained_author_paths_unchanged: 895,
  current_drift: currentDrift, trace_events: 256, recovery_order: 254, rm_enter_order: 255, rm_resolve_order: 256,
  pending: receipt.pending, original_ENOTEMPTY: 'NOT_REPRODUCED', joined_reporter_fragments: 1,
  original_named_assertion: 'native tool permission cancellation drains with no effect and cold approval cannot restart it',
  historical_full_byte_execution: false,
  historical_fixture_delta: 'Preexisting Promise.race diagnostic guard; current original scenario is not byte-identical historical full input.',
  scope: 'Current original permission cancellation, no-write and cold-approval assertions through the original diagnostic wrapper; not the E suite.',
  limits: 'One local macOS schedule; historical R03-10/11/13 reds retained. No universal cleanup, crash, cross-process, provider or whole-U02 acceptance.',
  whole_clause_pass: false, parent_acceptance: 0, production_writes: 0, w6_writes: 0,
  windows: 'USER_EXCLUDED_NOT_TESTED' };

const authorPath = join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/retained-defect-correspondence-20261024.json');
const author = json(authorPath);
const selected = ['W6-CLI-01', 'W6-SDK-02', 'W6-CH-01'].map(id => author.rows.find(row => row.id === id));
assert.ok(selected.every(Boolean));
const cli = 'src/cli/ProjectSessionRuntimeBundle.ts';
const oldCli = join(artifacts, 'W6/remediation/repair656', cli);
const previouslyReviewedOld = join(artifacts, 'W6/remediation/a2a-native-extension-1105', cli);
const previouslyReviewedNew = join(artifacts, 'W6/remediation/startup-native-lock-20261024-typed/PilotDeck', cli);
const observerCandidate = join(artifacts, 'W5/private-review-1316/candidate');
assert.ok(equal(oldCli, previouslyReviewedOld));
assert.ok(equal(join(cwd, cli), previouslyReviewedNew));
assert.ok(equal(join(cwd, cli), join(observerCandidate, cli)));
const observerTest = 'tests/nonfrontend-conformance/W6-remediation-knowledge-selection-identity.spec.ts';
assert.ok(equal(join(cwd, observerTest), join(observerCandidate, observerTest)));
const observerReview = json(join(base, 'reviews/w6-1641-independent-1645-source-1316.json'));
const observerReceipt = json(observerReview.receipt);
assert.equal(observerReceipt.counts.pass, 3); assert.equal(observerReceipt.source_unchanged, true);
assert.ok(read(observerReceipt.log).includes('W5_REAL_REGISTRY'));
const sdk = 'packages/sdk/src/transport.ts';
const sdkOld = join(artifacts, 'W6/remediation/repair03', sdk);
const sdkCurrent = read(join(cwd, sdk)), sdkBefore = read(sdkOld);
const connectPart = text => text.slice(text.indexOf('  connect():'), text.indexOf('  request('));
assert.equal(connectPart(sdkCurrent), connectPart(sdkBefore));
const embedded = 'packages/sdk/src/embedded.ts';
assert.ok(equal(join(cwd, embedded), join(artifacts, 'W6/remediation/repair03', embedded)));
const sdkPrivate = join(artifacts, 'W5/private-review-4940/w5-sdk-admission-disconnect-1161');
assert.ok(equal(join(cwd, sdk), join(sdkPrivate, sdk)));
const retainedSdk = join(artifacts, 'W5/private-review-4940/w5-sdk-reconciliation-818');
assert.ok(equal(join(cwd, sdk), join(retainedSdk, sdk)));
const releaseTest = 'tests/nonfrontend-conformance/W6-remediation-sdk-stream-release.spec.ts';
assert.ok(equal(join(cwd, releaseTest), join(retainedSdk, releaseTest)));
const attachment = 'src/adapters/channel/protocol/ImAttachmentStore.ts';
const attachmentOld = join(artifacts, 'W6/remediation/repair04', attachment);
const printer = ts.createPrinter({ removeComments: false });
const normalized = path => printer.printFile(ts.createSourceFile(attachment, read(path), ts.ScriptTarget.Latest, true));
assert.equal(normalized(join(cwd, attachment)), normalized(attachmentOld));
const deltaReport = 'reviews/w6-retained-three-deltas-independent-20261024';
const deltaRecord = { id: 'W5-W6-RETAINED-THREE-DELTAS-INDEPENDENT-20261024',
  status: 'INDEPENDENT_BOUNDED_SOURCE_RECONCILIATION', author_report: authorPath, behavior_runs: 0,
  rows: [
    { id: 'W6-CLI-01', file: cli, baseline_656_equals_1105: true,
      current_equals_prior_reviewed_frozen: true, current_equals_1316: true, original_fixture_equals_1316: true,
      reused: ['reviews/w6-retained-native-independent-20261024.json', 'reviews/w6-1641-independent-1645-source-1316.json'],
      observer_receipt: observerReview.receipt, observer_counts: observerReview.counts,
      observation: 'Scope/selection metadata and test observations are the previously reviewed delta. Publication hook runs before toolsTransferred=true; existing catch releases owned resources. The exact 1316 publication-observer failure uses actual ToolRegistry state: one active-to-disposed transition, original registration inactive, zero tools.',
      limits: '1316 provenance correction and unrecoverable five historical1639 inputs retained. Exact publication-observer failure only; not all callback schedules.' },
    { id: 'W6-SDK-02', file: sdk, connect_and_hello_region_equal: true, embedded_file_equal: true,
      current_transport_equals_independent_1161: true, current_transport_and_release_fixture_equal_retained_818: true,
      reused: ['reviews/w6-defect-review-1209.json', 'reviews/w6-substantive-review-4940.json'],
      observation: 'Only stream queue abandonment differs from repair03: local return/throw clears buffered values/error, resolves waiters, deletes streams and lastSeq; closed queue ignores late pushes. It sends no business cancellation. The original remote/embedded hello polling assertions retain their exact prior independent1209 coverage. 1161 disconnect covers request/stream rejection without replay; it is not a fresh hello timeout execution.',
      limits: '8188/8 is retained author evidence with prior source reconciliation, not newly executed independent stream-release evidence. No all-iterator or reconnect schedule acceptance.' },
    { id: 'W6-CH-01', file: attachment, syntax_tree_printer_equal_with_comments: true,
      observation: 'Direct diff changes indentation only around HTTP status and content-length checks. TypeScript AST printer output including comments is equal. Fetch/body deadline and existing refusal/cleanup branches retain their structure.',
      limits: 'Source equivalence for this indentation delta only; no new network/body/adapter behavior execution.' },
  ],
  no_actionable_new_finding_in_inspected_deltas: true, rerun_old_greens: false,
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false,
  original_denominator: 67, denominators_changed: false, whole_clause_pass: false, parent_acceptance: 0,
  windows: 'USER_EXCLUDED_NOT_TESTED' };

let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, originalReport + '.json'), JSON.stringify(originalRecord, null, 2));
add(join(base, originalReport + '.md'), `# Original Permission Scenario Independent Review

INDEPENDENTLY_VERIFIED_BOUNDED_ORIGINAL_SCENARIO. W5 copied the exact889-file author manifest plus three existing package/tsconfig inputs to its private candidate (892 files). Original protocol generator exited0, then the unchanged W4 diagnostic wrapper executed the original named permission cancellation/no-effect/cold-approval test1/1 exit0, cancel0/skip0. Receipt: ${receiptPath}. All895 retained author paths had unchanged size+mtime at execution; current/private/author inputs match. No W6, production or workspace generated outputs were written.

The raw log has256 contiguous native events. One reporter-split JSON record is joined only while parsing; the log is unchanged. Last restarted registry recovery resolves254, root rm enters255 with pending[], and rm resolves256. Pending at fixture end and after drain are both[]; the root is absent. Historical simultaneous ENOTEMPTY is NOT_REPRODUCED in this current original scenario. R03-10/11/13 historical reds remain preserved. This provides the previously missing original-scenario independent execution, not a replay of the earlier synthetic startup-lock assertion.

The original permission fixture already contains a Promise.race diagnostic guard; this is not byte-identical historical full-input execution. Only the one named diagnostic scenario ran, not the E suite. One macOS local schedule cannot establish all disposal/restart races, crash safety, other OS/processes or whole W4-U02 acceptance. Windows USER_EXCLUDED_NOT_TESTED. Shared node_modules was borrowed read-only and its bytes were not independently frozen. Parent acceptance0 and whole_clause_pass=false.
`);
add(join(base, deltaReport + '.json'), JSON.stringify(deltaRecord, null, 2));
add(join(base, deltaReport + '.md'), `# Retained Three Delta Independent Reconciliation

INDEPENDENT_BOUNDED_SOURCE_RECONCILIATION. Independently read the three explicit selected-source deltas in the current W6 retained report. No new behavior runner and no old-green rerun. This W5 successor closes only the stated source reconciliation, without changing W6 author disposition or whole-clause acceptance.

W6-CLI-01: repair656 source equals the old1105 source already used in the twelve-pair native retained review; current source equals that review's frozen new source and private1316. Thus its metadata/scopes/observation changes are the exact already-reviewed patch. Publication observation precedes toolsTransferred; actual disposal precedes notification; the existing rollback catch releases resources. Reused1316 independently ran3/3, including the exact throwing publication observer with an independently observed real ToolRegistry active-to-disposed transition, registration deactivation and zero remaining tools. Current source and original test equal1316 inputs. Its corrected overlaid1639 provenance and five unrecoverable old inputs remain explicit. No claim for every callback failure schedule.

W6-SDK-02: connect/openWithRetry/open/hello source region remains byte-equal to repair03, and embedded.ts is wholly equal. Prior independent1209 original remote/embedded hello polling assertions are reused within their bounds. Delta is queue abandonment: return/throw clears buffered values and error, closes pending waiters, deletes local stream/sequence records; late pushes are ignored. No remote cancellation is synthesized. Current transport equals independent1161 candidate (native disconnect request/stream rejection without replay). It and the release fixture also equal retained818 inputs, as reconciled in4940. Retained818 author8/8 is not upgraded into a new independent behavior run; disconnect is not presented as fresh hello execution.

W6-CH-01: direct diff is indentation around HTTP status/content-length checks. TypeScript parsed/printer output, including comments, is equal. Deadline-through-body and existing failure paths are structurally retained. This is source equivalence of the formatting delta, not a new real-network/body test.

No actionable new defect found in these inspected deltas. Exact paths and reuse reports are in the JSON companion. Original reds, original67/1096 denominators, owner/environment gaps and Windows USER_EXCLUDED_NOT_TESTED remain. No production/W6 writes or cross-chat send;parent acceptance0;whole_clause_pass=false.
`);
const { trace, ...compactReceipt } = receipt;
append(join(base, 'runs.jsonl'), [{ ...compactReceipt, receipt: receiptPath, review_report: originalReport + '.md' }]);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: originalRecord.id, status: originalRecord.status, report: originalReport + '.md', receipt: receiptPath,
    counts: receipt.counts, original_ENOTEMPTY: 'NOT_REPRODUCED', whole_U02_accepted: false,
    historical_full_byte_execution: false, cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: deltaRecord.id, status: deltaRecord.status, report: deltaReport + '.md', findings: selected.map(row => row.id),
    source_review_only: true, behavior_runs: 0, cross_chat_message_sent: false, whole_clause_pass: false },
]);
const runs = read(join(base, 'runs.jsonl')).trimEnd().split('\n').length + 1;
const queue = read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length + 2;
const checkpoint = `2026-10-24 original-scenario/delta checkpoint:W4-U02 private original permission diagnostic1/1 exit0,892 inputs drift0,895 author paths unchanged;256 native events recovery254->rm255/256,pending[],historical ENOTEMPTY NOT_REPRODUCED. Preexisting Promise.race guard means not historical full-byte replay;whole U02 remains open. Three retained W6 source deltas independently reconciled using exact prior1316/1209/4940/native receipts;no old-green rerun or W6 writes. ${runs} run rows/${queue} queue rows;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.`;
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ permission: receipt.counts, deltas: 3, new_behavior_runs: 1, runs, queue }));
