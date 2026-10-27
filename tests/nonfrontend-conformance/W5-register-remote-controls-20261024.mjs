import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const runs = ['', '-b', '-c', '-d'].map((suffix, i) => {
  const root = join(artifacts, 'W5/cron-remote-controls-20261024' + suffix);
  const receipt = JSON.parse(read(join(root, 'receipt.json')));
  const log = read(receipt.artifact);
  for (const [key, value] of Object.entries(receipt.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  assert.deepEqual(receipt.drift, []);
  assert.equal(receipt.exit_code, i === 3 ? 0 : 1);
  return { ...receipt, run_id: receipt.run_id + '-' + 'abcd'[i],
    receipt: join(root, 'receipt.json'), review_report: 'reviews/cron-remote-controls-20261024.md',
    classification: i === 3 ? 'AUTHOR_EXECUTED_BOUNDED_CHARACTERIZATION' : 'PRESERVED_FIXTURE_FAILURE',
    fixture_reason: [
      'Default JSON IPC omits undefined object fields; full native object comparison was performed across serialization.',
      'Owner startup unattended-policy-refresh close was incorrectly included in post-claim close absence.',
      'Scheduler returns before asynchronous task-lock acquisition; polling only activeRunCount could falsely declare completion.',
    ][i] };
});
const final = runs.at(-1);
assert.deepEqual(final.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
const historyReceipt = JSON.parse(read(join(artifacts, 'W5/r3210-lifecycle689-a/receipt.json')));
const reused = ['r3210-lifecycle689-a', 'r3210-lifecycle691-a', 'r3290-lifecycle693-a',
  'r3290-lifecycle695-a', 'r3520-fallback-713-a', 'r3560-native-generation-717-a'].map(id => {
  const receipt = join(artifacts, 'W5', id, 'receipt.json'), r = JSON.parse(read(receipt)), log = read(r.artifact);
  assert.equal(r.exit_code, 0);
  for (const [key, value] of Object.entries(r.counts)) assert.ok(log.split('\n').includes(`# ${key} ${value}`));
  for (const anchor of r.passing) assert.ok(log.split('\n').includes(anchor));
  return { id, receipt, counts: r.counts, exact_tap_verified: true,
    selected_current_comparison: ['src/cli/ProjectAutomationBundle.ts', 'src/cli/PilotDeckServerBootstrapBundle.ts'].map(file => {
      const captured = join(r.cwd, file), present = existsSync(captured);
      return { file, present_in_capture: present, equal_current: present ? readFileSync(captured).equals(readFileSync(join(cwd, file))) : null };
    }) };
});
const retainedHistory = historyReceipt.preserved.map(p => {
  assert.ok(readFileSync(p.original).equals(readFileSync(p.copy)));
  assert.equal(statSync(p.original).mtimeMs, p.mtime_ms);
  return { path: p.original, original_copy_bytes_equal: true, original_mtime_preserved: true };
});
const test = 'tests/nonfrontend-conformance/W6-remediation-automation-reentry.spec.ts';
const old = read(join(artifacts, 'W6/remediation/automation-restart-689', test));
const prefix = old.slice(old.indexOf('function deferred()'), old.indexOf('for (const family'));
assert.ok(read(join(cwd, test)).includes(prefix));
const supplementary = JSON.parse(read(join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/automation-repair686-current-20261024-rerun2.json')));
assert.equal(supplementary.evidence_role, 'SUPPLEMENTARY_AUTHOR_RECHECK_NOT_REQUIRED_FOR_EXISTING_COVERAGE');
const w6 = { id: 'W5-W6-REPAIR686-REUSE-20261024', disposition: 'READ_ONLY_REUSE_AND_SOURCE_REVIEW_BOUNDED',
  receipts: reused, original_history: retainedHistory, retained_helper_and_eight_scenario_prefix_equal: true,
  retained_prefix_characters: prefix.length, supplementary_provenance_correction: supplementary.provenance_correction,
  new_behavior_runs: 0, new_independent_groups: 0, whole_clause_pass: false, current_full_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(file, rows) {
  const last = read(file).trimEnd().split('\n').at(-1);
  patch += '*** Update File: ' + file + '\n@@\n-' + last + '\n+' + last + '\n'
    + rows.map(row => '+' + JSON.stringify(row)).join('\n') + '\n';
}
add(join(base, 'reviews/cron-remote-controls-20261024.md'), `# Cron Controls Across Native Writer Processes

One new bounded characterization passed 1/1 on a private 604-file current-source candidate, exit0, drift0. Two independent Node22 processes share one native pilotHome/project. The original native runtime starts and dispatches its once task through a gated local Gateway; a second native runtime starts while that run holds its task execution lock. No production change or real model/channel operation.

The newcomer reads the original running record. Public updateTask with its current revision returns running, and stopTask with exact task/run identity returns stopped=false. The full native record is unchanged after those calls. Public deleteTask(stopRunning=true) then returns deleted=true without stoppedRunId, deletes the shared task and invokes closeSession(cron:original, cron/task-removed) in the newcomer. The held original owner receives no abort or additional close, and no terminal history exists at that point. Newcomer stop completes. Voluntarily releasing the original iterator produces one completed history with the original task/run identity, leaves the task absent and invokes no additional original-owner close. The initial owner policy-refresh close is separately accounted before claim. This proves local return/state/call behavior only; separate Gateways' equal session strings do not prove they own one physical session.

The test deliberately characterizes this boundary, rather than claiming remote cancellation succeeded or treating the user's multi-writer requirement as an already-defined remote stop protocol. Source matches it: stopTaskInternal searches only local activeRuns; deleteTaskInternal continues after a false stop and calls shared delete plus local releaseTaskSessionById. CronFire terminal mutation does not resurrect a deleted task and only releases the once session when its own deletion matched. Owner/coordinator must decide the public contract for stopRunning against another process's live task, including refusal/routing, drain and original session-override ownership. Storage CAS, single claim and startup recovery greens do not close that control boundary.

Final receipt: ${final.receipt}
Final log: ${final.artifact}
Focused strict noEmit on the sole new test root:0 diagnostics/1357 sources. Three earlier fixture failures are retained in cron-remote-controls-20261024, -b and -c: JSON IPC omitted undefined fields; startup refresh close was not separated; an activeRunCount-only loop raced asynchronous execution-lock acquisition. The final fixture compares complete native records inside the worker, scopes closes to the held turn and waits for original terminal history as well as active count. These failures are not new product reds and do not replace any original red.

Same-host local filesystem/macOS only; no physical cancellation, remote channel effect, provider business settlement, cross-host filesystem, power-loss or full Gateway shutdown claim. Windows USER_EXCLUDED_NOT_TESTED; whole_clause_pass=false. All worker/test/compiler handles are terminal. No W6 writes or cross-chat send.
`);
add(join(base, 'reviews/cron-remote-controls-20261024.jsonl'), JSON.stringify({ id: 'W5-CRON-REMOTE-CONTROLS-20261024',
  status: 'BOUNDED_CHARACTERIZATION_REMOTE_STOP_CONTRACT_OPEN', runs,
  focused_types: { root: 'tests/nonfrontend-conformance/W5-cron-remote-controls-20261024.spec.ts', diagnostics: 0, sources: 1357, noEmit: true, scope: 'Current workspace sole explicit root' },
  original_reds_preserved: true, production_writes: 0, whole_clause_pass: false }));
add(join(base, 'reviews/w6-repair686-reuse-20261024.json'), JSON.stringify(w6, null, 2));
add(join(base, 'reviews/w6-repair686-reuse-20261024.md'), `# W6 Repair686 Retained Evidence Review

Read-only source and receipt reuse; no behavior runner and no independent group increment. Verified exact TAP counts and all passing anchors in six retained W5 independent receipts:68910/10,6912/2,6937/7,6951/1,7137/7 and7171/1. These remain separate frozen scopes, never a synthetic current suite. Original6860/6 and6886/10 logs equal their preserved copies and retain original mtimes. Current test retains the 5174-character helper/eight-scenario prefix of689, including the original repair686 scenes and queued-call controls.

Current ProjectAutomationBundle equals independently captured713 and717; it differs from689/691/693/695. Bootstrap equals retained689/691/693/695/713, and is absent from sparse717. Source comparison of689 to current shows the previousStop identity guard and standalone fallback handle retention/seal/drain additions; these have separate3310,3530,3550,3580 independent reports. This reconciles source ancestry and does not execute old686 scenes on current source or accept the current dependency closure.

Latest author automation-repair686-current-20261024-rerun2 explicitly records that supplementary output was overwritten after an initial shell error and root timestamps were estimated. Preserve its own supplementary-only role;14/14 is author evidence with those provenance limits, not a new independent pass or a replacement for retained receipts. No need to rerun already established behavior merely to repair that supplementary provenance.

The resumed-summary claims that native distinct generation and W4 provider/Cron review were pending are stale:3580 contains W5 native7171/1, and3640 consumes W4 R46 exact provider/Cron captures. Those bounded dispositions already exist and are reused, not recreated. Current multi-writer and stop-failure successors retain their separate later queues. Whole clauses/current full closure/physical release remain open; Windows USER_EXCLUDED_NOT_TESTED. No QQ/HTTP behavior touched, W6 files changed, production changed or cross-chat message sent.
`);
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: 'W5-CRON-REMOTE-CONTROLS-20261024', status: 'BOUNDED_CHARACTERIZATION_REMOTE_STOP_CONTRACT_OPEN',
    report: 'reviews/cron-remote-controls-20261024.md', receipt: final.receipt,
    request: 'Coordinator/Cron owner reconcile public stopTask and deleteTask(stopRunning=true) when another independent native process owns the live run; review bounded return/state/close behavior without inferring physical shared-session cancellation. W5 no production repair.',
    owner: 'Cron control owner/coordinator; W4 independent reviewer', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: w6.id, status: w6.disposition, report: 'reviews/w6-repair686-reuse-20261024.md',
    request: 'Reuse prior exact frozen independent scopes; latest overwritten supplementary author rerun is not independent acceptance. No new behavior rerun needed for established scopes.',
    new_behavior_runs: 0, cross_chat_message_sent: false, whole_clause_pass: false },
]);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ registered_runs: runs.length, final: final.counts, reused_receipts: reused.length, whole_clause_pass: false }));
