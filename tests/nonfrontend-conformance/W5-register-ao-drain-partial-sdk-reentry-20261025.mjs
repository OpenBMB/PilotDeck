import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const groups = [
  { name: 'ao-manager-multiproject-drain', status: 'AUTHOR_EXECUTED_PUBLIC_MANAGER_INDEPENDENT_PROJECT_DRAINS', tests: 2, initialDiagnostics: 3,
    clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR'],
    covered: 'Two original project runtimes in actual public Manager admit rerunPlan with the same runId but four distinct project-scoped sessions. First waits selected native final-state write then rejects exact Error/undefined;second independently waits original report-session close. Manager.stop synchronously seals both projects and refuses all three controls,start and bind,shares stop promise,and continues waiting after first caller receives its refusal until second close drains. First native state bytes remain original and history absent;second cold history contains one original executed record,plans both completed_no_report,all overrides/discovery locks clear,submits4/closes4/provider creates2. Stop fulfills because control-run rejection is consumed by Runtime allSettled,not propagated as a successful business result.',
    fixture: 'Initial a2/2 retained with three fixture-only strict diagnostics:missing required projectName,JSON.parse callback signature,and nonexistent applyLockFile property. b adds projectName,explicit parse callback,and removes nonexistent lock assertion;production unchanged. Final b2/2 strict0/1370.',
    remaining: 'Two manually admitted reruns,controlled narrow Gateway facade/native stores;no actual Scheduler firing,full Gateway/router,external model/resource release,cross-process AO state or arbitrary stop-failure aggregation. No claim that Manager stop success makes first business persistence succeed. Existing1420/1430 single-runtime and Manager-start evidence retained without rerun. AO31/32 remain pending W4,not independently accepted here.' },
  { name: 'ao-state-partial-public-start', status: 'AUTHOR_EXECUTED_PARTIAL_STATE_QUEUE_AND_PUBLIC_START_REFUSAL', tests: 1, initialDiagnostics: 1,
    clauses: ['always-on/PERSIST/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-03/BOUNDARY'],
    covered: 'Actual native write truncates state to an invalid JSON prefix then throws exact EIO Error while held. Second-instance same-path mutation cannot read before failed publication settles;then rejects native cold JSON parse with SyntaxError cause without a second write. Public bound Runtime.start,cold read,and another mutation all refuse damaged state while bytes/mtime remain unchanged and effects0/lock absent. Explicit fixture restoration of original bytes permits same Runtime.start/stop and keeps budget3/original pointer;explicit subsequent mutation increments once to4. No automatic repair is observed or claimed.',
    fixture: 'Initial a1/1 retained with one fixture-only strict diagnostic:seed raw write was called through Port that intentionally omits write. b seeds through concrete native DiscoveryStateStore with same paths;production unchanged. Final b1/1 strict0/1369.',
    remaining: 'Controlled fs EIO after real prefix write,not actual full disk/crash. Queue serializes mutations but is not atomic publication. External fixture restoration is recovery input,not product recovery. Public raw write remains outside mutation queue;no cross-process,symlink,fsync or full persistence contract. This extends prewrite-refusal evidence without repeating AO31/32 original greens or adding canonical defects.' },
].map(group => {
  const runs = ['a', 'b'].map(suffix => {
    const dir = join(artifacts, 'r3300-' + group.name + '-20261025-' + suffix), receipt = join(dir, 'receipt.json');
    const run = json(receipt), types = json(join(dir, 'focused-types-3810.json'));
    assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: group.tests, pass: group.tests, fail: 0, cancelled: 0, skipped: 0 });
    assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, suffix === 'a' ? group.initialDiagnostics : 0);
    return { ...run, receipt, focused_types: types };
  });
  const final = runs[1], manifest = json(final.candidate);
  for (const file of manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(final.cwd, file))), file);
  return { ...group, runs, report: 'reviews/' + group.name + '-20261025.md', frozen_inputs: manifest.files.length, whole_clause_pass: false };
});
const sdkReceipt = join(artifacts, 'private-sdk-initialization-close-reentry-20261025/receipt.json');
const sdkRun = json(sdkReceipt);
assert.equal(sdkRun.exit_code, 0); assert.deepEqual(sdkRun.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(sdkRun.drift, []); assert.deepEqual(sdkRun.current_drift, []); assert.deepEqual(sdkRun.author_changed, []);
assert.deepEqual(sdkRun.red_green_delta, ['packages/sdk/src/client.ts']); assert.equal(sdkRun.author_controls_provenance_only, 43);
const sdk = { status: sdkRun.classification, receipt: sdkReceipt, run: sdkRun, report: 'reviews/w6-sdk-initialization-close-reentry-independent-20261025.md',
  covered: 'One byte-identical original regression independently1/1. Thinking initialization request throws original PilotDeckError;external AbortSignal listener immediately calls asyncDispose and another disposal arrives while real second-owned MCP close is held. Read,reentrant disposal and repeated disposal all remain pending. Deferred rollback was published before abort dispatch;release drains second-before-first then closes transport once. Original read/result error identity retained,owned endpoints cleared,borrowed endpoint406/submits0. All15 frozen inputs equal current at execution.',
  remaining: 'One controlled synchronous signal reentry schedule only;no all callback schedules,normal multi-endpoint disposal ordering,transport physical release on refusal,remote compensation,full lifecycle/MAN,installed package or generated-source/type authority acceptance.43 author controls and strict0 are provenance only,not rerun. Prior reverse rollback and six SDK review candidates retain their historical bounded scopes after this delta.',
  whole_clause_pass: false, parent_acceptance: 0 };
assert.equal(rows('runs.jsonl').length, 922); assert.equal(rows('coordination-requests.jsonl').length, 415);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
for (const group of groups) {
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.name}\n\n${group.covered}\n\n${group.fixture}\n\n${group.frozen_inputs} final frozen inputs drift0;receipts:${group.runs.map(run => run.receipt).join(' and ')}.\n\n${group.remaining}\n\nNo production edit;Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged;whole_clause_pass=false;goal ACTIVE.\n`);
}
add(join(base, sdk.report.replace('.md', '.json')), JSON.stringify(sdk, null, 2));
add(join(base, sdk.report), `# W5 SDK Initialization Close Reentry Independent Review\n\n${sdk.covered}\n\nRed-to-green delta only client.ts;test unchanged. Frozen execution drift0 and author/red source/logs/receipts bytes+mtime unchanged. Receipt:${sdk.receipt}.\n\n${sdk.remaining}\n\nNo production/W6 edits,subagents,cross-chat sends,build/install or remote effects. Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged;whole_clause_pass=false;goal ACTIVE.\n`);
const newRuns = [...groups.flatMap(group => group.runs.map(run => ({ ...run, review_report: group.report }))), { ...sdkRun, receipt: sdkReceipt, review_report: sdk.report }];
for (const run of newRuns) assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', newRuns);
append('coordination-requests.jsonl', [...groups.map(group => ({ request_id: 'W5-' + group.name.toUpperCase() + '-20261025', report: group.report, status: group.status, whole_clause_pass: false })),
  { request_id: sdkRun.run_id, report: sdk.report, receipt: sdkReceipt, status: sdk.status, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), selected = groups.filter(group => group.clauses.includes(row.subrequirement_id));
  if (!selected.length) continue;
  for (const group of selected) {
    const key = group.name.replaceAll('-', '_') + '_20261025'; assert.equal(row[key], undefined);
    row[key] = { report: group.report, receipt: group.runs[1].receipt, assertion: group.runs[1].passing,
      status: group.status, original_remaining_preserved: row.remaining, whole_clause_pass: false }; links++;
  }
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 6);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 public AO drain/state checkpoint:Manager two independent live project drains final2/2 strict0/1370;partial state queue/cold/public-start refusal then explicit restoration1/1 strict0/1369;initial fixture diagnostics retained. SDK initialization close reentry independent1/1 current15 equal,43 controls provenance only.927 runs/418 queue/73 defects/531 clauses;no production edit;AO31/32 pendingW4,no repeat;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
