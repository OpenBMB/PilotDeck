import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl'));
const linuxRoot = join(artifacts, 'r2450-native-linux-a'), providerRoot = join(artifacts, 'r0503-cron-real-provider-b');
const entries = [
  { id: 'W5-2450-native-linux', key: 'native_linux_2450', root: linuxRoot,
    source: ['src/always-on/runtime/SignalWatcher.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/LIFE/BOUNDARY', 'always-on/UNI-07/BOUNDARY', 'always-on/CONF/BOUNDARY'],
    typecheck: join(linuxRoot, 'typecheck-2450.json'),
    covered: 'Actual jinan40 Linux x64 kernel5.15.0-60-generic with borrowed Node22.23.1/tsx4.22.3/TypeScript5.9.3,804 frozen files byte-compared remotely. Native recursive watcher receives existing nested file changes, starts once, closes original native handle once, emits nothing after stop. Public original Always-On runtime admits native watcher dormancy clear, stop stays pending before held native state write, cold disk stays unchanged until release, then dormant clears, no Gateway effect and no post-stop write. AO19 repair behavior now exercised on Linux separately from prior macOS evidence.',
    remaining: 'One Linux Node/kernel/filesystem profile and existing nested path only; no all-distribution/inotify exhaustion/mount/new-directory/symlink/watch-error fallback guarantee. State write is deliberately held through original store wrapper. No whole scheduler/provider lifecycle, fsync/power-loss or full native sandbox acceptance. Source SignalWatcher comment says Linux attaches root only, but observed selected Node22 profile delivered nested events; source comment is not a current-version behavior verdict.',
    report: 'reviews/linux-native-signal-2450.md' },
  { id: 'W5-2460-cron-real-provider', key: 'real_provider_2460', root: providerRoot,
    source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/model/ModelRuntime.ts'],
    clauses: ['cron/EXT/BEHAVIOR', 'cron/EXT/BOUNDARY', 'cron/RUNTIME/BOUNDARY', 'cron/PERSIST/BOUNDARY'],
    typecheck: join(providerRoot, 'typecheck-2460.json'),
    covered: 'Native Cron due task consumes controlled narrow Gateway adapter backed by real original ModelRuntime Anthropic route provider2/claude-sonnet-5. Authorized environment credential loaded only inside test process, matched existing configured route without persisting values. Exactly one HTTP send,200 response, one text and one message-end, no retry, close once. Exact run/task/session retained in one native completed history; cold new runtime list returns original run and keeps history bytes, no resend.',
    remaining: 'Controlled narrow Gateway event adapter, not full Gateway/AgentLoop/provider tool-use, cancellation, timeout or every provider/model.32 output tokens, one real send, retries0 and bounded45second controller. Credential values, endpoint and model response text excluded from explicit report; native task event output contains only nonsecret requested OK result. No real channel/business deployment. Initial a stopped before stream work, sends0 and failed0/1; preserved as fixture timing error, not product defect. b waits original result callback then stop, passes1/1. Full Always-On real-provider execution/report remains pending smallest viable consumer.',
    report: 'reviews/cron-real-provider-2460.md' },
];
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
const newNames = new Set(); let attachmentCount = 0;
for (const [index, entry] of entries.entries()) {
  const run = JSON.parse(read(join(entry.root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.passing.length, [2, 1][index]);
  assert.equal(JSON.parse(read(entry.typecheck)).diagnostics, 0);
  const drift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(entry.root, file))));
  for (const file of [...entry.source, ...candidate.tests]) assert.ok(!drift.includes(file), file);
  const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
  const otherNames = new Set(runs.filter(row => !['W5-2450-native-linux-a', 'W5-0503-cron-real-provider-a', 'W5-0503-cron-real-provider-b'].includes(row.run_id))
    .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
  for (const name of assertions) { assert.ok(!otherNames.has(name)); assert.ok(!newNames.has(name)); newNames.add(name); }
  Object.assign(entry, { status: 'AUTHOR_EXECUTED_BOUNDED', run_id: run.run_id, artifact: run.artifact,
    candidate: run.candidate, test: candidate.tests[0], assertions, current_drift_at_binding: drift,
    independent_review: 'W4 pending', windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false,
    current_whole_dependency_closure_accepted: false });
  if (index === 0) { assert.equal(run.remote_frozen_files_byte_equal, true); entry.profile = run.profile; }
  else {
    const safe = JSON.parse(read(join(entry.root, 'provider-safe-result.json')));
    assert.deepEqual([safe.sends, safe.http_status, safe.text_events, safe.terminal_events, safe.closed], [1, 200, 1, 1, 1]);
    assert.equal(safe.history[0].outcome, 'completed'); entry.safe_provider_receipt = join(entry.root, 'provider-safe-result.json');
    const initial = runs.find(row => row.run_id === 'W5-0503-cron-real-provider-a'); assert.equal(initial.exit_code, 1);
    assert.equal(JSON.parse(read(join(artifacts, 'r0503-cron-real-provider-a/provider-safe-result.json'))).sends, 0);
  }
  add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
  add(join(base, entry.report), '# W5 Environment Evidence ' + (index === 0 ? '2450' : '2460') + '\n\nAUTHOR_EXECUTED_BOUNDED actual' + run.passing.length + '/' + run.passing.length + ', local focused types0.\n\n' + entry.covered + '\n\n' + entry.remaining
    + '\n\nCurrent drift at binding: ' + (drift.join(', ') || 'none') + '. Windows user explicitly excluded, not tested, no PASS or evidence-based nonapplicability. Environment authorization overrides prior historical no-provider/no-Linux restrictions. No production/shared environment changes or cross-chat sends.\n');
}
const clausesPath = join(base, 'clauses.jsonl');
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); let touched = false;
  for (const entry of entries.filter(entry => entry.clauses.includes(row.subrequirement_id))) {
    assert.ok(!row[entry.key]); row[entry.key] = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
    touched = true; attachmentCount++;
  }
  if (touched) replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(attachmentCount, 8); assert.equal(newNames.size, 3);
const report = 'reviews/environment-authorization-2470.md';
add(join(base, report), '# W5 Environment Authorization And Progress 2470\n\nLatest user authorization inherited through coordinator and common remediation/README.md. Actual get_goal confirmed existing W5 goal active; reuse it. Provider credentials load only process-local from designated environment file, no key output/copy. Linux jinan40 W5-only remote directories, borrowed existing Node/dependencies, one runner. Windows explicitly excluded/not tested, original clauses retained, not PASS/not evidence-based NOT_APPLICABLE. Historical blanket authorization restrictions are superseded for these profiles.\n\n2450 Linux native recursive watcher and AO19 signal-write stop drain2/2,804 frozen file comparisons;2460 actual provider Cron b1/1, one send/200, cold exact history no resend. Initial provider a0/1 with sends0 preserved as fixture stop timing. Separate focused local typechecks0. Added3 distinct selected names294 to297, eight clause attachments; historical41 first reds/31 findings/38 W6 bounded groups retained.\n\nPending concrete profiles: Always-On real-provider execution/report consumer; Linux native Cron persistence/cold recovery and task execution-world sandbox if existing dependencies permit. No claim all Linux/provider gaps closed. Full W1/W4 graph, real-channel sends, fsync/power-loss and cross-process transaction semantics remain separate. Normal accepted-answer W6 async cleanup waits stable delivery;586 source-only. Existing native Gateway/AgentLoop and E01-E03 cases are reused, no unrelated rerun.\n');
const update = 'Checkpoint2470: environment authorization now executed: jinan40 Linux native recursive watch/AO19 signal drain2/2,804 frozen files verified; real provider native Cron b1/1 with one HTTP200 send and cold no-resend history, initial a0/1 sends0 fixture timing retained. Local focused types0; new3 names294 to297/eight clause attachments. Earlier2370 loader2,2400 Cron config3,2420 original provider forwarding7,2430 standalone2 bound; no synthetic combined run. W4 independent receipts now cover all nine2240/PT01 bounded repairs, author status preserved. W6 dialog2390 separate34/15 brings groups38. Historical41 first reds/31 findings retained. Windows explicitly user-excluded/not tested, no PASS or NOT_APPLICABLE. Linux/provider residuals are pending concrete work, no longer blanket unauthorized. Goal active; no production/shared build/dependency/commit/deploy/channel-send edits.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
for (const [name, row] of [
  ['coordination-requests.jsonl', { request_id: 'W5-2470-ENVIRONMENT-PROFILES', status: 'AUTHORIZED_MINIMUM_EXECUTED_MORE_PENDING', report,
    executed: entries.map(entry => entry.id), pending: ['Always-On real provider execution/report', 'Linux Cron persistence/cold recovery', 'Linux task execution-world dependency assessment'],
    windows: 'USER_EXCLUDED_NOT_TESTED', cross_chat_message_sent: false }],
  ['changes.jsonl', { id: 'W5-2470-ENVIRONMENT-PROFILES', production: [], report, unique_selected_green_names: 297,
    historical_first_red_assertions: 41, findings: 31, whole_clause_pass: false }],
]) { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ new_names: 3, clause_attachments: 8, selected_names: 297, goal_complete: false }));
