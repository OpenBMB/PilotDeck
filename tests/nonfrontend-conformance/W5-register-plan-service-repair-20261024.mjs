import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const root = join(artifacts, 'ao-plan-service-repair-20261024');
const read = path => readFileSync(path, 'utf8');
const repair = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(repair.candidate));
assert.equal(repair.exit_code, 0); assert.deepEqual(repair.counts, { tests: 6, pass: 6, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(repair.drift, []);
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(repair.cwd, file))));
const source = 'src/always-on/web/DiscoveryPlanService.ts', test = 'tests/nonfrontend-conformance/W5-ao-plan-service-20261024.spec.ts';
const beforeSource = read(join(root, 'before', source)), afterSource = read(join(cwd, source));
const expected = beforeSource.replace(
  '    logCaughtError("src/always-on/web/DiscoveryPlanService.ts:276 readRawPlanRecord", caughtError, {  });\n    return null;',
  '    logCaughtError("src/always-on/web/DiscoveryPlanService.ts:276 readRawPlanRecord", caughtError, {  }, { expected: (caughtError as NodeJS.ErrnoException | null)?.code === "ENOENT" });\n    if ((caughtError as NodeJS.ErrnoException | null)?.code === "ENOENT") return null;\n    throw caughtError;')
  .replace('    updates: { status: string; executionSessionId?: string; executionToken?: string },\n  ) {\n',
    '    updates: { status: string; executionSessionId?: string; executionToken?: string },\n  ) {\n    const normalizedStatus = updates.status;\n')
  .replace('    if (!cycle) throw makeError("Work cycle not found", "NOT_FOUND");\n\n    const normalizedStatus = updates.status;\n',
    '    if (!cycle) throw makeError("Work cycle not found", "NOT_FOUND");\n\n');
assert.equal(afterSource, expected);
const oldTest = read(join(root, 'before', test)), newTest = read(join(cwd, test));
assert.ok(newTest.startsWith(oldTest.replace('readFile, writeFile', 'readFile, unlink, writeFile')));
const reds = ['', '-b'].map(suffix => join(artifacts, 'ao-plan-service-20261024' + suffix, 'receipt.json'));
for (const path of reds) {
  const r = JSON.parse(read(path)); assert.equal(r.exit_code, 1); assert.equal(r.counts.pass, 2); assert.equal(r.counts.fail, 2);
  assert.equal(read(join(r.cwd, source)), beforeSource);
}
const sdkRoot = join(artifacts, 'private-sdk-borrowed-20261024');
const sdk = JSON.parse(read(join(sdkRoot, 'receipt.json')));
assert.equal(sdk.exit_code, 0); assert.equal(sdk.counts.pass, 1); assert.equal(sdk.retained_author_paths_unchanged, 32);
const record = { status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW',
  authority: 'Coordinator human delegation22:55: R4/R5/R6 original batch repair authorization remains valid; DiscoveryPlanService.ts unique W5 owner',
  authorization_correction: 'Prior unauthorized labels were incorrect for this same-domain AO26/AO27 repair. Historical author records and original reds remain preserved;this successor governs current disposition.',
  production: [source], before_source: join(root, 'before', source), frozen_candidate: repair.candidate,
  receipt: join(root, 'receipt.json'), counts: repair.counts,
  focused_types: { root: test, diagnostics: 0, sources: 212, noEmit: true },
  source_delta: 'Exactly two localized hunks: capture existing consumed status before first await; readRawPlanRecord returns null only for ENOENT and rethrows other caught reasons.',
  original_reds: reds, original_four_assertions_preserved: true,
  added_controls: ['Malformed index rejects SyntaxError;removed index yields legitimate NOT_FOUND', 'Status getter original Error rejects without changing applying cycle/linked plan or cleanup'],
  limits: 'No permission/path matrix,wire caller mutation,executionToken validation,real apply or independent acceptance. Original67 denominator unchanged;supplemental finding ledger counts are not that denominator.',
  production_repair: true, repair_authorized: true, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const report = 'reviews/ao-plan-service-repair-20261024.md';
add(join(base, report), `# AO26/AO27 Authorized Repair

AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW. Coordinator22:55 reaffirms original R4/R5/R6 authorization and unique W5 ownership of ${source}. Earlier production-repair-unauthorized wording in the original reports was a classification error,not a newly required permission. This successor records the correction without overwriting the original2/4 evidence. No other owner's production file changed.

Production delta is exactly two localized hunks from preserved pre-edit source ${record.before_source}:capture normalizedStatus=updates.status before the first await in updateCycleExecution;readRawPlanRecord catches ENOENT as missing and throws all other original caught reasons. This covers consumed scalar status without adding semantics to unused executionSessionId/executionToken. Existing valid missing plan/index still maps to NOT_FOUND;malformed JSON preserves SyntaxError. No new schema/path/permission policy.

Frozen candidate ${repair.candidate},577 input files drift0,actual child exit0 with6/6/cancel0/skip0. Original four assertions retain their bodies apart from added unlink import;two added controls distinguish SyntaxError from missing index,and preserve status getter Error/no native cycle mutation. Finalize mutation now cold-reads applied/archived with one dispose/clear. Normal overview/report queue/finalize and event-refusal partial-commit controls remain green. Sole-root strict0 diagnostics/212 sources. Original two2/4 receipts ${reds.join(' and ')} remain unchanged;both production baselines equal the pre-edit source. Current/source/test equal frozen repair inputs. Baseline included unrelated earlier W5 changes;they are preserved,not claimed as this repair.

Original67 issue denominator and original1096 accounting remain unchanged. AO26/AO27 and other newly found command counterexamples are supplemental records;the historical status strings65/67 defects were raw local ledger row counts,not replacements for original67. New supplemental register explicitly records this distinction. No E04/E05 recount or parent/whole-clause acceptance.

W4 exact review package:pre-edit source/test under ${root}/before;frozen repair manifest+test.log+receipt above;preserved original2/4 candidates;this report and JSON. Review exactly the two source hunks,six assertions and original preservation. Local coordination request is registered;no cross-chat message sent. No independent PASS claimed. Windows USER_EXCLUDED_NOT_TESTED;read-only borrowed dependencies not independently frozen;no real apply/provider effect or expanded permission/path matrix.
`);
add(join(base, 'reviews/ao-plan-service-repair-20261024.json'), JSON.stringify(record, null, 2));
add(join(base, 'reviews/supplemental-findings-20261024.json'), JSON.stringify({
  original_issue_denominator: 67, original_accounting_denominator: 1096, denominators_changed: false,
  scope: 'Supplemental native command/service counterexamples discovered20261024;not a redefinition of original batch acceptance denominator',
  findings: ['W5-CR-19', 'W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-AO-25', 'W5-AO-26', 'W5-AO-27'],
  raw_defects_jsonl_rows: 67, raw_rows_are_original_denominator: false, whole_clause_pass: false }, null, 2));
const defects = join(base, 'defects.jsonl');
for (const line of read(defects).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['W5-AO-26', 'W5-AO-27'].includes(row.id)) {
    Object.assign(row, { status: record.status, production_repair: true, repair_authorized: true,
      original_global_findings_denominator_unchanged: true, supplemental: true, authorized_repair_20261024: record });
    replace(defects, line, JSON.stringify(row));
  }
}
const sdkReport = 'reviews/w6-sdk-borrowed-current-independent-20261024.md';
add(join(base, sdkReport), `# SDK Borrowed Endpoint Independent Review

INDEPENDENTLY_VERIFIED_BOUNDED W6-SDK-01. W5 copied exact27 author frozen inputs to a private candidate,ran existing protocol generator and SDK TypeScript build there,then original unchanged initialization-timeout test1/1 exit0. Receipt ${sdkRoot}/receipt.json;source drift0;all32 author source/report/log/manifest paths retain size+mtime. No W6 or workspace build/generated output writes.

Read original test and current client cleanup source:prepareGatewayMcpServers classifies an endpoint with preexisting config as borrowed;acquiredMcpServers contains only newly started endpoints;timeout and ordinary close act on that acquired set. Original test starts a real local MCP HTTP listener before query creation,holds set_mcp_servers,then observes timeout,transport close,zero submissions/endpoint closes and406 HTTP before+after. Its finally releases pending request and closes listener using original owner method. One current private execution passes.

Only this borrowed-endpoint timeout boundary is refreshed. Existing owned/late acquisition and current transport iterator evidence retain separate receipts. No installed-package/external MCP/cross-process/OS-crash or whole SDK lifecycle acceptance. Original author red unchanged,no original suite rerun or parent acceptance. Windows USER_EXCLUDED_NOT_TESTED;borrowed dependencies not independently frozen.
`);
add(join(base, 'reviews/w6-sdk-borrowed-current-independent-20261024.json'), JSON.stringify({
  id: 'W5-W6-SDK-BORROWED-CURRENT-INDEPENDENT-20261024', disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED',
  author: 'W6/remediation/sdk-borrowed-current-20261024.json', receipt: join(sdkRoot, 'receipt.json'),
  counts: sdk.counts, exact_source_inputs: 27, author_paths_unchanged: 32,
  new_groups: 1, whole_clause_pass: false, w6_writes: 0 }, null, 2));
append(join(base, 'runs.jsonl'), [{ ...repair, receipt: record.receipt, findings: ['W5-AO-26', 'W5-AO-27'],
  classification: 'AUTHORIZED_AUTHOR_REPAIR_PENDING_W4', review_report: report },
{ ...sdk, receipt: join(sdkRoot, 'receipt.json'), review_report: sdkReport }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: 'W5-AO26-AO27-REPAIR-20261024',
  status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW', findings: ['W5-AO-26', 'W5-AO-27'], report,
  receipt: record.receipt, frozen_candidate: record.frozen_candidate, authorization: record.authority,
  request: 'Coordinator route exact two source hunks and six native assertions to W4;original2/4 reds preserved;supplemental accounting only.', cross_chat_message_sent: false, whole_clause_pass: false },
{ request_id: 'W5-W6-SDK-BORROWED-CURRENT-INDEPENDENT-20261024', status: 'INDEPENDENTLY_VERIFIED_BOUNDED',
  report: sdkReport, receipt: join(sdkRoot, 'receipt.json'), counts: sdk.counts,
  parent_acceptance: 0, cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.plan_service_20261024) {
    row.plan_service_20261024.authorized_repair = { report, receipt: record.receipt, counts: '6/6 exit0',
      focused_types: '0/212', pending_w4: true, original_reds_preserved: true, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 authorized AO26/AO27 repair checkpoint:Coordinator22:55 authorization correction applied;exact two DiscoveryPlanService hunks,frozen577 inputs6/6 exit0 strict0/212,original2/4 preserved,W4 exact review pending. Original67/1096 denominators unchanged,new findings supplemental;67 raw defect rows are not denominator replacement. W6 SDK borrowed-timeout independently1/1 private build27 inputs/32 author paths unchanged.820 run rows/327 queue rows/531 clauses;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ repair: repair.counts, sdk: sdk.counts, original_denominator: 67, supplemental: true }));
