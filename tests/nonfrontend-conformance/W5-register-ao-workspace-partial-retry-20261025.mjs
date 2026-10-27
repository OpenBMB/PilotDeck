import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-workspace-partial-retry-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0); assert.equal(types.diagnostics, 0);
const files = json(run.candidate).files;
const drift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(drift, []);
const observation = read(run.artifact).split('\n').find(line => line.startsWith('# {"controlledFastCopyRefusals":'));
assert.ok(observation); const observed = JSON.parse(observation.slice(2));
assert.equal(observed.controlledFastCopyRefusals, 3); assert.equal(observed.failedHandlePublished, false);
assert.equal(observed.removedSourceFileRetainedInRetryDestination, true); assert.equal(observed.cleanControlContainsRemovedFile, false);
const report = 'reviews/ao-workspace-partial-retry-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_NATIVE_WORKSPACE_PARTIAL_FALLBACK_AND_EXPLICIT_RETRY', receipt, run, types,
  captured_inputs: files.length, current_drift_at_registration: drift, observed,
  covered: 'Actual ToolRegistry alias/ToolRuntime controlled permission/original auto workspace tool/native SnapshotCopyProvider. Controlled cp child exit1 forces native fs.cp fallback. Wrapper copies one actual source file into exact native destination,holds then throws original EIO;ToolRuntime returns tool_execution_failed with original message/call identity,ctx.handle remains absent,no automatic retry or state/cycle/history/phase files. Fixture source deletes that copied file and adds another. Restored original fs.cp explicit same-run retry succeeds,ctx.handle publishes fs.cp/reused=false,and destination contains both current source and the removed-source residual with exact original residual ns mtime. Separate clean-run native fs.cp control contains only current source. Original retained source bytes/ns mtime unchanged;duplicate tool admission refuses;all owned destinations disposed in finally.',
  interpretation: 'SnapshotCopyProvider.prepare targets baseDir/runId without pre-cleaning or rollback. Native fallback cp uses recursive/errorOnExist=false and merges an existing target. Failure is returned before a handle is produced,so the tool cannot publish a disposal handle;an explicit same-run retry may report a new workspace while retaining a partial predecessor file. Existing4160 rejects before allocation and workspace-tool-runtime uses a successful copy. This adds a concrete partial-allocation/retry boundary,not a repeat of those cases. No canonical defect or mandatory cleanup semantics assigned;owner must decide partial-destination lifecycle and retry isolation policy.',
  limits: 'One named case1/1 strict0/1350. Native local macOS filesystem and fallback fs.cp only;cp process failure is a controlled EventEmitter exit,not a real clonefile refusal. Partial copy is a controlled wrapper after actual disk copy,not natural OS EIO/disk-full/crash/power-loss. Not Manager/Gateway/DiscoveryFire workspace-failure cleanup,AgentLoop,default permission,hooks,model,git worktree,Linux/Windows or cross-process proof. Fixture source mutation deliberately occurs between calls;no atomic source snapshot claim. Native target removed only by explicit test cleanup,not automatic product recovery. Windows USER_EXCLUDED_NOT_TESTED.',
  production_edits: [], cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0,
  local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1108);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 550);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Workspace Partial Copy And Explicit Retry\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  files.length + ' captured inputs current-equal.1109 runs/551 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report, classification: evidence.status });
append('coordination-requests.jsonl', { request_id: 'W5-AO-WORKSPACE-PARTIAL-RETRY-20261025', status: evidence.status, report,
  independent_review: 'PENDING_W4', owner_disposition: 'PARTIAL_WORKSPACE_ALLOCATION_AND_RETRY_ISOLATION_POLICY_OPEN', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_workspace_partial_retry_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', { id: 'W5-AO-WORKSPACE-PARTIAL-RETRY-20261025', report, production: [], runs: 1109, coordination: 551, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native partial fallback copy1/1 strict0/1350:tool failure publishes no handle,partial target retained;explicit same-run retry merges removed-source file while clean-run control excludes it.1109 runs/551 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1109, coordination: 551, linked, inputs: files.length }));
