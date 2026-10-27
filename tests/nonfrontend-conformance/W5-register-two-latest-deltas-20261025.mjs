import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const reports = [];
for (const scope of ['http-envelope-identity', 'public-host-selection']) {
  const http = scope === 'http-envelope-identity';
  const captures = ['red', 'fixed', 'controls'].map(phase => {
    const receipt = join(artifacts, 'W5/two-latest-deltas-' + scope + '-' + phase + '/receipt.json');
    const run = json(receipt), manifest = json(run.candidate);
    assert.equal(run.exit_code, phase === 'red' ? 1 : 0);
    assert.deepEqual(run.counts, phase === 'red' ? { tests: 3, pass: 0, fail: 3, cancelled: 0, skipped: 0 }
      : { tests: phase === 'fixed' ? 3 : http ? 10 : 4, pass: phase === 'fixed' ? 3 : http ? 10 : 4, fail: 0, cancelled: 0, skipped: 0 });
    assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
    assert.equal(manifest.files.length, run.source_files);
    for (const file of manifest.files) {
      const original = manifest.supplemental.find(item => item.file === file)?.source ?? join(manifest.author, file);
      assert.ok(readFileSync(join(manifest.candidate, file)).equals(readFileSync(original)));
    }
    assert.equal(read(run.artifact).includes('# fail ' + (phase === 'red' ? 3 : 0)), true);
    return { receipt, run };
  });
  const target = captures[1].run.target;
  assert.ok(readFileSync(join(json(captures[1].run.candidate).candidate, target)).equals(readFileSync(join(workspace, target))));
  const typeReceipt = join(artifacts, 'W6/remediation/' + (http ? 'http-envelope-identity-types' : 'public-host-selection-type-closure') + '-20261025/types-receipt.json');
  const types = json(typeReceipt); assert.deepEqual(types.diagnostics, []);
  assert.ok(readFileSync(join(types.candidate, target)).equals(readFileSync(join(workspace, target))));
  const report = 'reviews/w6-' + scope + '-latest-independent-20261025.md';
  const evidence = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_LATEST_EXACT_DELTA', scope, target, report,
    requested_by: 'W6-FINITE-TWO-LATEST-DELTAS-REVIEW-20261025', captures,
    source_review: http
      ? 'Only red/green production delta is requestInput spread before transport-owned kind/method/messageId. Full current HttpModuleClient read:constructor copies binding/methods;call captures body/readOnly/signal before discovery;manifest validates identity/protocol/contract/transport/required methods and copies cached query results;requestJson checks budget before dispatch,after parse and in catch,then clears timer/listener;response validation and request correlation remain. No blocking finding in exact scope.'
      : 'Only red/green production delta snapshots profile/defaultSelection,binds original forTool to original context,captures each method descriptor once,freezes inventory,validates captured callable methods and uses that same table for calls. Full adapter switch/error/callback/domain-client paths read;borrowed provider functions remain unbound as before. No blocking finding in exact scope.',
    covered: http
      ? 'Original native localhost envelope regressions independently0/3->3/3. Each field kind/method/messageId crossed with mutation/readOnly:one discovery/two POSTs,generated module-http-1/2,business IDs/nested content/caller unchanged,transport options absent. Latest client selected controls10/10:held original binding/route,required method refusal before POST,transport manifest array detachment,admitted response correlation,elapsed parser timeout2 and expired discovery/POST mutation/readOnly4. Deadline fixture is unchanged prior frozen input added explicitly to latest controls candidate.'
      : 'Original localhost HTTP selected-provider fixtures independently0/3->3/3:old/new profile/default/catalog/tools,original/replacement context function,and removed/added capability inventory routing. Latest controls4/4 separately:canonical native model validation/original error projection,NDJSON and SSE bytes/headers,and new W5 original context receiver/function retention. New control also proves borrowed receiver-state changes remain visible,input unchanged,and returned fallback defaultSelection is detached on each query.',
    limits: http
      ? 'Fixed783 inputs,current drift runtimePorts.ts/PluginRuntime.ts;controls786 including one explicit prior frozen deadline fixture,current drift runtimePorts.ts. Exact HttpModuleClient is current-equal;not current whole closure. Author report773 behavior count is superseded by actual manifest783 here. HTTP selected control child exit0/10 passes;wrapper initially exited1 because expected skipped13 but Node emitted only10 selected tests/skipped0. Immutable receipt retains erroneous expected field;registrar validates actual counts/log without rerun. Fourteen author controls,all earlier full controls and compiler are not repeated. Original schema mismatch characterization remains historical;separate prior joint8/8 review,not this run,establishes current four samples reject in both schema/runtime. No global message-ID uniqueness,all inputs/getters/proxies,precise timer/early hostile-fetch settlement,remote rollback,full schema/type/installed authority.'
      : 'Fixed769 inputs and controls773 inputs each retain5 current differences:AgentSessionRuntimeBundle.ts,HttpModuleClient.ts,runtimePorts.ts,PluginRuntime.ts,projectBinding.ts. Exact publicHostRuntimeAdapter is current-equal;not current whole closure. Three native-wire controls execute createNativeHostCapabilityProvider separately from runtime-adapter-specific3+1;no transitive claim that every adapter method was physically exercised. Context snapshot retains original function/receiver,not owner internal-state clone. Nine author lifecycle controls and compiler not repeated. No complete hot replacement/domain commit/provider physical lifetime,all method schemas or remote effects.',
    type_provenance: { receipt: typeReceipt, diagnostics: 0, sourceFiles: types.sourceFiles,
      target_current_equal: true, role: 'AUTHOR_STRICT_RECEIPT_ONLY_NOT_INDEPENDENT_RERUN_OR_FULL_TYPE_CLOSURE_ACCEPTANCE' },
    author_bytes_and_mtimes_preserved: true, production_edits: [], cross_chat_message_sent: false,
    whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
  reports.push(evidence);
}
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1100);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 544);
for (const evidence of reports) {
  add(join(base, evidence.report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
  add(join(base, evidence.report), '# W5 Latest ' + evidence.scope + ' Independent Review\n\n' + [evidence.source_review,
    evidence.covered, evidence.limits,
    'Author strict target matches current;strict0/' + evidence.type_provenance.sourceFiles + ' reused without compiler rerun. Author/red/input bytes and mtimes preserved. All new files are W5 only;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0;goal ACTIVE.'].join('\n\n') + '\n');
}
append('runs.jsonl', reports.flatMap(evidence => evidence.captures.map(({ receipt, run }) => ({ ...run, receipt, review_report: evidence.report }))));
append('coordination-requests.jsonl', reports.map(evidence => ({ request_id: 'W5-TWO-LATEST-' + evidence.scope.toUpperCase() + '-INDEPENDENT-20261025',
  status: evidence.status, report: evidence.report, requested_by: evidence.requested_by, independent_runs: 3,
  whole_clause_pass: false, cross_chat_message_sent: false })));
append('changes.jsonl', reports.map(evidence => ({ id: 'W5-TWO-LATEST-' + evidence.scope.toUpperCase() + '-INDEPENDENT-20261025',
  report: evidence.report, production: [], independent_runs: 3, whole_clause_pass: false })));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Two W6 latest exact deltas independently reviewed:HTTP identity0/3->3/3+selected10/10;public-host selection0/3->3/3+native wire/receiver4/4. Exact targets current-equal,closure drifts explicit,no blocking findings in scope.1106 runs/546 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1106, coordination: 546, reports: reports.map(row => row.report), exact_targets_current_equal: true }));
