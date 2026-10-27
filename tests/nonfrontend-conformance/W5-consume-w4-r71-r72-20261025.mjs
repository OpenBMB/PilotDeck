import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = process.cwd(), base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const w4 = join(workspace, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W4/remediation';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const reports = ['r70-frozen-successor-review-2300', 'r70-resource-b-review-2330'].map(name => json(join(w4, name + '.json')));
const roots = ['R71-r70-frozen-successor-2300-c', 'R72-r70-resource-b-2330-b'].map(name => join(artifacts, name));
const receipts = roots.map(root => json(join(root, 'receipt.json')));
assert.equal(reports[0].status, 'ORIGINAL_R70_EIGHT_INDEPENDENTLY_VERIFIED_RESOURCE_FRESHNESS_OPEN');
assert.equal(reports[1].status, 'BOUNDED_RESOURCE_REPAIR_VERIFIED_NO_FACTORY_REFUSAL_CONTRACT_ACCEPTED');
const runRows = [{ ...receipts[0], root: roots[0], log: join(roots[0], 'test.log') },
  ...receipts[1].runs.map(run => ({ ...run, root: roots[1], log: join(roots[1], run.name + '.log') }))];
assert.deepEqual(runRows.map(run => [run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit]),
  [[8, 0, 0, true], [8, 0, 0, true], [0, 1, 1, true], [0, 1, 1, true]]);
let verifiedSources = 0, verifiedPreserved = 0;
const laterDocumentChanges = [];
for (const root of roots) {
  const inputs = json(join(root, 'input-verification.json'));
  for (const [kind, rows] of [['sources', inputs.sources], ['preserved', inputs.preserved]]) {
    for (const row of rows) {
      assert.equal(statSync(row.copy).size, row.bytes);
      if (kind === 'preserved' && row.source === join(base, 'reviews/r70-frozen-successor-delivery-20261025.md')) {
        laterDocumentChanges.push({ source: row.source, frozen_copy: row.copy,
          reason: 'Live report later corrected1436 and received successor addenda;W4 original evidence copy is preserved separately.' });
      } else {
        assert.equal(statSync(row.source).size, row.bytes);
        assert.equal(statSync(row.source).mtimeMs, row.source_mtime_ms);
        assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file ?? row.source);
      }
      if (kind === 'sources') verifiedSources++; else verifiedPreserved++;
    }
  }
}
for (const run of runRows) {
  const log = read(run.log);
  for (const name of ['tests', 'pass', 'fail', 'cancelled', 'skipped']) {
    assert.equal(Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1]), run.counts[name]);
  }
  if (run.exit_code === 1) {
    assert.ok(log.includes('Cancelled builtin deletion requires a resource rebuild factory.'));
    assert.ok(log.includes('result_unknown'));
  }
}
const currentOwner = ['src/extension/plugins/protocol/plugin.ts', 'src/extension/plugins/runtime/PluginRuntime.ts', 'src/extension/plugins/runtime/PluginRegistry.ts'];
for (const file of currentOwner) assert.ok(readFileSync(join(workspace, file)).equals(readFileSync(join(reports[1].candidate, file))), file);
const report = 'reviews/w4-r71-r72-consumed-20261025.md';
const evidence = { reviews: reports, receipts: roots.map(root => join(root, 'receipt.json')),
  verified_source_rows: verifiedSources, verified_preserved_rows: verifiedPreserved,
  later_live_document_changes: laterDocumentChanges,
  current_selected_owner_files_equal_b: currentOwner, new_behavior_execution: false,
  new_typecheck: false, existing_independent_commands_received: 4, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(path, value) {
  assert.ok(!existsSync(path));
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, rows, count) {
  const path = join(base, name), lines = read(path).trimEnd().split('\n'); assert.equal(lines.length, count);
  replace(path, lines.at(-1), lines.at(-1) + '\n' + rows.map(JSON.stringify).join('\n'));
}
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), `# W4 R71 And R72 Independent Dispositions Received

Consumed exact W4 reports/raw receipts/TAP/input verification without rerunning behavior. R71 original1715-c pair8/8 natural exit0 independently accepts the retired-owner and output-style-admission repairs within their frozen scope;API/object-identity cancellation green did not prove resource usability. Original R70 red and1715-c closed-resource supplement remain preserved. R71 source888/preserved17 rows verified byte-equal with recorded source lengths/mtimes. The1436 type count is authoritative;earlier1440 prose was already corrected in W5.

R72 independently executes B new repair8/8 natural exit0 and two separate exact unchanged no-factory assertions,each0/1 natural exit1. Both retained reds refuse with result_unknown before any successful cancelled acknowledgement. W4 accepts the evidenced contract tightening:missing/unusable reconstruction stays fenced;trusted fresh factory resource validates before publication. This closes the concrete unsafe shallow-wrapper readmission in W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01 within B. It does not make the original full8 green,all builtins cancellable or every wrapper/resource isolated. Author original7/8 and legacy4/5 remain historical failed commands. Cleanup-error execution/retry-after-cleanup-failure were not added and remain outside accepted runtime evidence.

R72 source889/preserved16 rows verified against W4 captures;combined1777 source/33 preservation rows checked. Source bytes/lengths/mtimes match except the expected live W5 delivery-report change after R71 capture (1436 correction and successor addenda);its W4 frozen copy retains the original captured length and is explicitly listed rather than claiming live prose equality. Raw TAP totals match all four independent command receipts. Current three selected owner files (protocol,Runtime,Registry) equal B;no entire-current dependency closure inference. W4 verified70755 dependency metadata/link identities,zero escapes,one unresolved internal desktop link;it explicitly did not perform full dependency byte comparison or new typecheck. W5's separate dependency-byte and1437-source type receipts retain their own authority.

W8 request54 statement in W4 report is context only;actual Web cancelled behavior,full W7/request54 independent chain and resource/config/file/subprocess completion are not accepted here. W6 participant native17 is separate. No cross-chat sends or W4/W6/W8/production writes. Existing W4 commands are registered once as received independent runs,not new W5 executions.1173 runs/598 coordination/74 raw defects/531 subrequirements/256 changes;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.
`);
append('runs.jsonl', runRows.map((run, index) => ({ ...run, run_id: index === 0 ? 'W5-RECEIVED-W4-R71-20261025'
  : 'W5-RECEIVED-W4-R72-' + run.name.toUpperCase() + '-20261025', author: 'W4',
  artifact: run.log, receipt: join(run.root, index === 0 ? 'receipt.json' : run.name + '-receipt.json'),
  review_report: report, classification: 'EXISTING_W4_INDEPENDENT_COMMAND_RECEIVED_NOT_W5_RERUN',
  production_edits: [], whole_clause_pass: false, parent_acceptance: 0 })), 1169);
append('coordination-requests.jsonl', reports.map((review, index) => ({ request_id: 'W5-CONSUMED-W4-R' + (71 + index) + '-20261025',
  status: review.status, report, independent_report: join(w4, index ? 'r70-resource-b-review-2330.json' : 'r70-frozen-successor-review-2300.json'),
  receipt: review.receipt, cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 })), 596);
append('changes.jsonl', [{ change_id: 'W5-W4-R71-R72-CONSUMED-20261025', report, independent_commands_received: 4,
  new_w5_executions: 0, production_edits: [], original_red_preserved: true, whole_clause_pass: false }], 255);
const defects = join(base, 'defects.jsonl');
const line = read(defects).trimEnd().split('\n').find(row => JSON.parse(row).id === 'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01');
replace(defects, line, JSON.stringify({ ...JSON.parse(line), status: 'INDEPENDENTLY_VERIFIED_BOUNDED_RESOURCE_REPAIR',
  independent_review_received: { report, independent: reports[1], receipt: reports[1].receipt,
    original_no_factory_expectations_remain_red: true, all_builtins_cancellable: false, whole_clause_pass: false } }));
for (const name of ['r70-resource-repair-successor-b-20261025.md', 'r70-resource-repair-frozen-20261025.md', 'r70-frozen-successor-delivery-20261025.md']) {
  const path = join(base, 'reviews', name), firstLine = read(path).split('\n')[0];
  replace(path, firstLine, firstLine + '\n\n2026-10-25 [W4 R71/R72 received](w4-r71-r72-consumed-20261025.md):original1715-c8 independently bounded;B fresh-resource8 and no-factory explicit refusal independently accepted. Original two no-factory success expectations remain red,not original8 acceptance. Historical pending/open wording below is superseded only within that frozen scope.');
}
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), firstLine = read(path).split('\n')[0];
  replace(path, firstLine, '2026-10-25 W4 R71/R72 consumed:1715-c original8 independent0;B resource8 independent0,two original no-factory expectations each red1 confirm accepted refusal contract.Resource01 independently bounded repaired;full Web/resource universal claims false.1173 runs/598 coordination/74 defects/531 subrequirements/256 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + firstLine);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
