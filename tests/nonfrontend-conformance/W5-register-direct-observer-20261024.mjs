import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-direct-observer-20261024';
const read = path => readFileSync(path, 'utf8');
const receiptPath = join(root, 'receipt.json'), receipt = JSON.parse(read(receiptPath));
const candidate = JSON.parse(read(receipt.candidate)), test = candidate.tests[0];
assert.equal(receipt.exit_code, 0); assert.equal(receipt.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(receipt.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
const drift = candidate.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))));
assert.deepEqual(drift, [test]);
const transpile = source => ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext, sourceMap: false, inlineSourceMap: false } }).outputText;
assert.equal(transpile(read(join(cwd, test))), transpile(read(join(receipt.cwd, test))));
const report = 'reviews/cron-direct-observer-20261024.md';
const record = { id: 'W5-CRON-DIRECT-OBSERVER-20261024', status: 'AUTHOR_EXECUTED_BOUNDED_ASSERTION',
  receipt: receiptPath, candidate: receipt.candidate, counts: receipt.counts, source_files: 604,
  current_drift: drift, test_type_only_delta_transpiled_output_equal: true,
  focused_types: { root: test, diagnostics: 0, sources: 1357, noEmit: true },
  first_type_diagnostics_retained: ['home implicit any circular inference', 'runtime implicit any circular inference',
    'closeSession input implicit any', 'cold implicit any circular inference'],
  assertion: 'Direct injected RuntimeObservationSink.emit synchronous Error/undefined refusal leaves native create/update receipts successful and stale expectedRevision conflict intact.',
  evidence: 'Each reason produces2 original confirmed mutation observations at revisions0/1. Native cold task has Updated/revision1;stale update gives conflict without third observation. One session close,override absent,history empty,turn effects0.',
  reused: ['W5-native-observer-refusal-3590.spec.ts downstream RuntimeEntityStore refusal',
    'W5-cron-mutation-observation-1220.spec.ts commit ordering and conflict silence'],
  limits: 'Synchronous direct emit boundary;not async sink rejection,strict deliver acceptance,process-local dropped-record aggregation or telemetry. CR20 telemetry refusal red remains independent. No whole entity-history completeness claim.',
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false, whole_clause_pass: false,
  original_issue_denominator: 67, denominators_changed: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-direct-observer-20261024.json'), JSON.stringify(record, null, 2));
add(join(base, report), `# Direct Cron Observation Refusal

AUTHOR_EXECUTED_BOUNDED_ASSERTION:1/1 exit0/cancel0/skip0. Exactly one named case runs Error and undefined synchronous refusal variants against actual CronRuntime and native store. Frozen604-file candidate and raw log at ${root};receipt ${receiptPath}. Source drift0 at execution. Current test subsequently adds only explicit TypeScript annotations after four inference diagnostics;transpiled JavaScript before/after is equal. Final sole-root strict0 diagnostics/1357 sources. No behavior rerun for erased annotations.

Reuse first:3590 uses RuntimeEntityStore with a failing downstream,and1220 checks mutation observation after native commit and absence on conflict. The new assertion injects the failing sink directly into CronRuntime so RuntimeObservation.record catch itself owns refusal containment. With either Error or undefined,create returns revision0 and update returns success/revision1;fresh native store confirms Updated and1. A stale expectedRevision0 returns conflict and preserves that task without another emitted record. The sink sees exact created/updated confirmed entity changes with original task/project/session correlations. Two attempted emits per variant;no business submit/abort,empty history,one original close and override removed.

The raw stderr contains original runtime-observation record failure diagnostics for both thrown types. This demonstrates business-result containment for synchronous emit;it does not establish whole history availability or dropped-record aggregation. Async emit misuse,strict deliver(),telemetry and external sinks remain separate. In particular CR20 post-commit telemetry rejection is retained and is not contradicted by this green. No production/W6/cross-chat changes,original67/1096 unchanged,parent acceptance0,whole_clause_pass=false,Windows USER_EXCLUDED_NOT_TESTED. Borrowed node_modules bytes are not independently frozen.
`);
append(join(base, 'runs.jsonl'), [{ ...receipt, classification: record.status, receipt: receiptPath, review_report: report,
  current_drift: drift, test_type_only_delta_transpiled_output_equal: true, focused_types: record.focused_types }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: record.id, status: record.status, report,
  receipt: receiptPath, counts: receipt.counts, cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (['cron/CALL/BEHAVIOR', 'cron/UNI-06/BEHAVIOR', 'cron/PROJECTION/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.direct_observer_20261024 = { report, receipt: receiptPath, counts: '1/1 exit0',
      limits: record.limits, whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 direct-observer checkpoint:native Cron direct sink synchronous Error/undefined containment1/1;create/update cold revisions0->1,stale conflict,no third observation/effects0;strict0/1357 after erased annotations (transpiled JS equal),first4 type diagnostics retained. New supplemental CR24 query selection/limit reds andAO28 dual queue token red registered. W6 SDK03/04+CH02 exact1209 source/fixture/receipt reuse,zero rerun.827 run rows/334 queue rows/69 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ counts: receipt.counts, test_type_only_delta: true, sources: 1357 }));
