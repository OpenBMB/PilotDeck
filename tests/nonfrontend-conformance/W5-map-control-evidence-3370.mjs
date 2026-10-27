import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = f => readFileSync(f, 'utf8');
const json = f => JSON.parse(read(f)), rows = f => read(f).trimEnd().split('\n').map(JSON.parse);
const ledger = rows(join(base, 'runs.jsonl')), inventory = rows(join(base, 'reviews/automation-manifest-inventory-3280.jsonl'));
const specs = [
  ['W5-0503-cron-gateway-controls-b', 'tests/nonfrontend-conformance/W5-cron-gateway-controls-2920.spec.ts', ['cronCreate', 'cronList', 'cronUpdate', 'cronDelete', 'cronStop', 'cronRunNow']],
  ['W5-0503-ao-gateway-controls-b', 'tests/nonfrontend-conformance/W5-ao-gateway-controls-2950.spec.ts', ['alwaysOnApply', 'alwaysOnAbort']],
  ['W5-0503-automation-gateway-observation-h', 'tests/nonfrontend-conformance/W5-automation-gateway-observation-2890.spec.ts', ['alwaysOnRerunPlan']],
];
const captures = specs.map(([id, test, calls]) => {
  const run = ledger.find(r => r.run_id === id); assert.ok(run); assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1);
  assert.ok(read(run.artifact).split('\n').includes(run.passing[0]));
  const root = dirname(run.candidate), raw = read(join(root, test)); assert.equal(raw, read(join(cwd, test)));
  const ast = ts.createSourceFile(test, raw, ts.ScriptTarget.Latest, true), found = new Map();
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      if (calls.includes(name)) { const list = found.get(name) ?? []; list.push(ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1); found.set(name, list); }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast); for (const call of calls) assert.ok(found.has(call), id + ':' + call);
  const selected = ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts',
    'src/always-on/runtime/AlwaysOnManager.ts', 'src/gateway/client/InProcessGateway.ts'];
  for (const f of selected) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))), f);
  return { run_id: id, test, assertion: run.passing[0].replace(/^ok \d+ - /, ''), artifact: run.artifact, candidate: run.candidate,
    calls: Object.fromEntries(found), selected_source_equal_current: selected,
    bundle_equal_current: readFileSync(join(root, 'src/cli/ProjectAutomationBundle.ts')).equals(readFileSync(join(cwd, 'src/cli/ProjectAutomationBundle.ts'))) };
});
const w4 = json(join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/reviews/W5/automation-review-1704.json'));
const observation = w4.runs.find(r => r.id === 'R40-gateway-observation'); assert.equal(observation.counts.pass, 1); assert.equal(observation.exit_code, 0);
assert.ok(readFileSync(join(observation.snapshot, specs[2][1])).equals(readFileSync(join(dirname(captures[2].candidate), specs[2][1]))));
assert.ok(read(observation.log).includes(captures[2].assertion));
const receipts = rows(join(base, 'reviews/w4-automation-receipts-3160.jsonl'));
for (const id of ['W5-0503-cron-gateway-controls-b', 'W5-0503-ao-gateway-controls-b']) {
  const receipt = receipts.find(r => r.author_run === id); assert.ok(receipt); assert.equal(receipt.status, 'INDEPENDENTLY_VERIFIED_BOUNDED');
  assert.equal(json(receipt.receipt).exit_code, 0); assert.ok(read(receipt.log).includes(captures.find(r => r.run_id === id).assertion));
}
const mapping = { createTask: 'cronCreate', listTasks: 'cronList', updateTask: 'cronUpdate', deleteTask: 'cronDelete', stopTask: 'cronStop',
  runTaskNow: 'cronRunNow', applyCycle: 'alwaysOnApply', abortRun: 'alwaysOnAbort', rerunPlan: 'alwaysOnRerunPlan' };
const entries = inventory.flatMap(object => object.control_methods.map(method => {
  const call = mapping[method.method], capture = captures.find(c => c.calls[call]); assert.ok(capture);
  return { id: 'W5-3370-' + object.class + '-' + method.method, object: object.class, source: object.source,
    implementation_line: method.implementation_line, method: method.method, gateway_call: call,
    test: capture.test, test_lines: capture.calls[call], assertion: capture.assertion, run_id: capture.run_id, candidate: capture.candidate,
    artifact: capture.artifact, manifest_status: method.manifest_status, status: 'EXISTING_NAMED_CHAIN_EVIDENCE_MAPPED',
    source_relation: 'Selected four native classes and Gateway equal frozen captures;bundle drift excludes full current composition acceptance',
    whole_method_all_branches_accepted: false, whole_clause_pass: false };
}));
assert.equal(entries.length, 18);
const report = 'reviews/public-control-map-3370.md'; let patch = '*** Begin Patch\n';
function add(file, value) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, 'reviews/public-control-map-3370.jsonl'), entries.map(JSON.stringify).join('\n'));
add(join(base, report), `# W5 Public Control Evidence Map3370

EXISTING_NAMED_CHAIN_EVIDENCE_MAPPED only;no runner,new candidate,new green or production edit. All18 implemented narrow control links from actual Port/class inventory3280 now map to exact frozen tests/TAP/source:6 Cron methods each runtime/manager and3 AO methods each runtime/manager. The mapper extracts call sites from original test AST,checks original named passing TAP and source bytes,and records per-method implementation/test lines. Mapping a method is not all its branches,all input combinations,concurrency or current full composition acceptance.

2920 original exact Gateway/native chain covers create,list cold history,conflict/valid update,delete,runNow child and active stop.2950 original exact chain covers apply/abort,original parent-child/session/lock/override and held abort/close with cold unknown refusal.2890 original exact chain covers rerunPlan execute/report through shared native manager/runtime and live query. Read original full test bodies to interpret these assertions;method call occurrence alone is not a behavioral proof. Existing W4 R41-2920/R41-2950 receipts and R40-gateway-observation1/1 are rechecked against original TAP/test. No independent counts added.

The four native class sources and InProcessGateway equal the original three captures. ProjectAutomationBundle differs from all three historical captures;their accepted bounded composition remains frozen and is not promoted to current full closure. Current lifecycle693/695 independent3310 and new standalone3330 are distinct exact profiles. Runtime bindings are default native classes;Gateway methods forward through published managers to those runtime methods. Class AST method links and original source calls establish the chain;no spy or source instrumentation is introduced.

Six Cron manifest omissions from3280 remain omissions despite executed calls.3310 native discovery/state evidence and3350 history bound counterexample remain separate;the map cannot turn listTasks into complete history or read-only acquisition proof. AO abort/rerun fallback not_configured evidence2430 and standalone3320 drain reds remain separate from enabled manager controls. Missing MAN completeness,exact owner graph,control error/stop branches and entity source/completeness propagation retain original remaining requirements.

Four requirement attachments:cron/CALL/INVENTORY,always-on/CALL/INVENTORY,cron/MAN/BOUNDARY,always-on/MAN/BOUNDARY. Original remaining text retained;whole_clause_pass=false.325 W5 greens/60 W6 groups/provider10 unchanged. Historical41/31 plus continuation3 boundary counterexamples2 findings retained,original67/1096 and2830 unchanged. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE.
`);
let links = 0; const clauseFile = join(base, 'clauses.jsonl');
for (const before of read(clauseFile).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!['cron/CALL/INVENTORY', 'always-on/CALL/INVENTORY', 'cron/MAN/BOUNDARY', 'always-on/MAN/BOUNDARY'].includes(row.subrequirement_id)) continue;
  row.public_control_map_3370 = { report, inventory: 'reviews/public-control-map-3370.jsonl',
    source_link_count: row.subrequirement_id.startsWith('cron/') ? 12 : 6, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clauseFile, before, JSON.stringify(row)); links++; }
assert.equal(links, 4);
append(join(base, 'coordination-requests.jsonl'), { request_id: 'W5-3370-PUBLIC-CONTROL-MAP', status: 'EXISTING_NAMED_CHAIN_EVIDENCE_MAPPED',
  report, method_links: 18, existing_captures: captures.map(c => c.run_id), new_execution: false, new_green_names: 0, cross_chat_message_sent: false, whole_clause_pass: false });
append(join(base, 'changes.jsonl'), { id: 'W5-3370-PUBLIC-CONTROL-MAP', production: [], report, method_links: 18, requirement_links: links,
  new_execution: false, new_green_names: 0, selected_w5_green_names: 325, bounded_w6_groups: 60, whole_clause_pass: false });
const update = 'Checkpoint3370:18 public control implementation links mapped to exact2920/2950/2890 original named tests/TAP and W4 R41/R40,AST call lines plus four native class/Gateway bytes checked. Four CALL inventory/MAN boundary attachments;no rerun/new count. Current bundle drift/full closure and six Cron manifest omissions remain;standalone3330/history3350 reds separate.325 W5/60 W6/provider10;remaining-handoff-3360 authoritative open list;goal ACTIVE.';
for (const n of ['status.md', 'handoff.md']) { const f = join(base, n), heading = read(f).split('\n')[0]; replace(f, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));
console.log(JSON.stringify({ method_links: entries.length, links, captures: captures.map(c => c.run_id), new_execution: false }));
