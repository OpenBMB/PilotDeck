import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1046); assert.equal(rows('coordination-requests.jsonl').length, 507);
const batchReport = 'reviews/w6-sdk-store-batch-admission-independent-20261025.md';
const batchRuns = ['red', 'fixed', 'controls'].map(name => {
  const receipt = join(artifacts, 'private-selected-closure-independent-20261025/sdk-store-batch-' + name, 'receipt.json');
  const run = json(receipt);
  assert.equal(run.exit_code, name === 'red' ? 1 : 0);
  assert.equal(run.counts.pass, name === 'red' ? 0 : name === 'fixed' ? 2 : 3);
  assert.equal(run.counts.fail, name === 'red' ? 2 : 0);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, name === 'red' ? ['packages/sdk/src/session-store.ts'] : []);
  for (const item of run.preserved) { assert.equal(statSync(item.file).size, item.size); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
  return { ...run, receipt, review_report: batchReport };
});
const [red, fixed] = batchRuns, files = json(red.candidate).files;
assert.deepEqual(files, json(fixed.candidate).files);
const delta = files.filter(file => !readFileSync(join(red.cwd, file)).equals(readFileSync(join(fixed.cwd, file))));
assert.deepEqual(delta, ['packages/sdk/src/session-store.ts']);
const batch = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_BATCH_IMPORT_ADMISSION', executions: batchRuns, delta,
  covered: 'Identical memory/native-file fixtures independently0/2->2/2. Holding first actual append completion then mutating nested second entry,replacing third and appending fourth formerly changed imported data. Complete structuredClone admission now retains original3 entries/3 ordered single-entry batches,caller edits and original project. Three selected original controls3/3 cover batch size/subpath/UUID dedup/order,exact second append Error without third batch,and empty input append0.',
  reuse: 'Nine prior append/read/version/order cases from author12-control command not rerun. W5 independent store admission/read reports retain their own frozen scope;latest batch source delta makes older whole-closure equality statements historical. Selected new control file only executes3 cases while retaining entire author provenance.',
  limits: 'Local mirror only;no Gateway history/source authority,multiwriter,crash/fsync or transaction across batches. Prior successful batches remain after refusal;no rollback/retry. Complete input clone allocation is not bounded by batch size. StructuredClone-compatible data only;arbitrary getters/functions/proxies/invalid size outside measured repair. Author strict0/311 not independently rerun. Fixed/control closures current-equal,original author bytes/mtimes preserved.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
const languageReport = 'reviews/ao-rerun-language-20261025.md';
const languageRoot = join(artifacts, 'r3300-ao-rerun-language-20261025-a');
const languageRun = json(join(languageRoot, 'receipt.json')), types = json(join(languageRoot, 'focused-types-3810.json'));
assert.equal(languageRun.exit_code, 0); assert.equal(languageRun.counts.pass, 2); assert.deepEqual(languageRun.drift, []); assert.equal(types.diagnostics, 0);
const languageFiles = json(languageRun.candidate).files;
for (const file of languageFiles) assert.ok(readFileSync(join(languageRoot, file)).equals(readFileSync(join(workspace, file))), file);
const language = { status: 'AUTHOR_EXECUTED_PARSED_LANGUAGE_PUBLIC_MANAGER_RERUN_EXECUTION_REPORT', run: languageRun, focused_types: types,
  captured_inputs: languageFiles.length,
  covered: 'Parsed en/zh-CN each passes through actual public AlwaysOnManager.rerunPlan,one native project storage acquisition and real execution/report phases over original active-cycle workspace. Both exact first-line language branches,original Markdown/workspace,session/run identity and override cwd checked at Gateway submit. Actual report tool writes original report;fresh PlanStore sees completed/original cycle,one executed parent history retained. Both original sessions close once,overrides absent,source bytes/ns mtime unchanged,native discovery lock absent.',
  reuse: 'Earlier bq/0705 covers discovery language and normalized project;ao-language-consumer final-b covers native Manager apply en/zh-CN. Reused separately,not rerun. New2 cases fill public rerun execute/report language gap from those explicit remaining texts.',
  limits: 'Controlled terminal Gateway facade,no AgentLoop/model/provider;Manager not started,scheduler inactive. Workspace already exists and is deterministically reused,so no workspace-phase prompt/creation proof. No full fresh discovery/workspace/execute/report pipeline,actual model language interpretation or physical Session release. Exact candidate pending W4 review;whole clause false.',
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
const configReport = 'reviews/config-field-evidence-successor-20261025.md';
const selected = [
  ['cron.enabled', 'W5-0503-cron-disabled-tick-b', ['src/cron/config/parseCronConfig.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronScheduler.ts']],
  ['cron.maxConcurrentRuns/timezone', 'W5-0503-local-bi', ['src/cron/config/parseCronConfig.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronScheduler.ts']],
  ['cron.runTimeoutMinutes', 'W5-0503-cron-active-control-b', ['src/cron/config/parseCronConfig.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts']],
  ['alwaysOn.trigger.recentUserMsgMinutes/heartbeatStaleSeconds/cooldownMinutes', 'W5-0503-local-bj', ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryGates.ts']],
  ['alwaysOn.projects/language/discovery/dailyBudget', 'W5-0503-local-bq', ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryGates.ts', 'src/always-on/runtime/DiscoveryFire.ts']],
  ['alwaysOn.trigger.tickIntervalMinutes/preferChannel', 'W5-0503-local-bs', ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryGates.ts']],
  ['alwaysOn.language/apply', 'W5-3300-ao-language-consumer-20261025-b', ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryFire.ts']],
].map(([fields, id, sources]) => {
  const run = rows('runs.jsonl').find(row => row.run_id === id); assert.ok(run);
  const manifest = json(run.candidate), root = manifest.candidate ?? run.cwd ?? join(run.candidate, '..');
  const source_comparisons = sources.map(file => {
    assert.ok(existsSync(join(root, file)), file);
    return { file, current_equal: readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))) };
  });
  const log = read(run.artifact);
  const names = log.split('\n').filter(line => /^ok \d+ - W5 (0650|0705|1200|1400|parsed)/.test(line)); assert.ok(names.length);
  return { fields, run_id: id, artifact: run.artifact, candidate: run.candidate, actual_run_exit: run.exit_code, named_greens: names, source_comparisons };
});
const anchors = [
  ['src/always-on/runtime/DiscoveryScheduler.ts', 'const intervalMs = Math.max(1_000, this.deps.config.trigger.tickIntervalMinutes * 60_000);'],
  ['src/always-on/runtime/DiscoveryScheduler.ts', 'staleSeconds: this.deps.config.trigger.heartbeatStaleSeconds,'],
  ['src/always-on/runtime/DiscoveryGates.ts', 'const target = pickPreferredLease(fresh, config.trigger.preferChannel) ?? fresh[0];'],
  ['src/always-on/runtime/DiscoveryFire.ts', 'language: this.deps.config.language,'],
  ['src/cron/runtime/CronRuntime.ts', 'runTimeoutMs: this.config.runTimeoutMinutes * 60_000,'],
  ['src/cron/runtime/CronScheduler.ts', 'if (this.deps.activeRunCount() >= this.deps.config.maxConcurrentRuns) {'],
].map(([file, text]) => { const lines = read(join(workspace, file)).split('\n'), line = lines.findIndex(value => value.includes(text)) + 1; assert.ok(line); return { file, line, text }; });
const config = { status: 'CURRENT_CONFIG_FIELD_EVIDENCE_RECONCILED_WITH_PRECISE_RESIDUALS', selected, anchors,
  current_addition: { report: languageReport, candidate: languageRun.candidate },
  bounds: 'Parser/loader/reload2350/2370/2400 and20261024 config-lifecycle report retain exact scopes.3110 Cron and3180 AO native watcher plus six CLI AST statements retain VM/full-OS limits. All declared config fields have located consumer evidence;that does not prove all combinations,alternate backends/platforms or current full dependency closure. Historical source changes are listed per selected owner file without rerunning or relabeling old green.',
  prefer_channel: 'Gate selects preferred lease/fallback;Scheduler uses only ok/reason and calls Fire with runId/startedAt. No selected lease or channel destination forwarded. Existing pure gate assertion proves selection,not result delivery. No new routing contract inferred.',
  language_remaining: 'Discovery/apply older bounded evidence plus new public rerun execution/report. Fresh workspace-phase language still only source correspondence and remains locally executable;full fresh pipeline is distinct. Model interpretation requires its exact profile.',
  superseded: 'Historical3720 topology pending and workflow missing pause/resume are superseded by user multiwriter decision/R57-R59 and workflow3980/R49 receipt. CR13/PL04 earlier unrepaired text now superseded only by author frozen repairs pending W4. Keep historical indices unchanged.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (file, data) => { const path = join(base, file), last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + data.map(JSON.stringify).join('\n')); };
for (const [report, result, title, parts] of [
  [batchReport, batch, 'SDK Batch Import Independent Review', [batch.status, batch.covered, batch.reuse, batch.limits]],
  [languageReport, language, 'AO Public Rerun Language Consumer', [language.status, language.covered, language.reuse, language.limits, '2/2 strict0/1370;' + languageFiles.length + ' captured inputs current-equal.']],
  [configReport, config, 'Config Field Evidence Successor', [config.status, config.bounds, config.prefer_channel, config.language_remaining, config.superseded]],
]) {
  add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, report), '# ' + title + '\n\n' + [...parts, '1050 runs/510 coordination/73 raw defects/531 subrequirements. Original reds retained;goal ACTIVE;whole_clause_pass=false. No production edit,cross-chat send,build/install or external effect.'].join('\n\n') + '\n');
}
append('runs.jsonl', [...batchRuns, { ...languageRun, receipt: join(languageRoot, 'receipt.json'), focused_types: types, review_report: languageReport }]);
append('coordination-requests.jsonl', [
  { request_id: 'W5-W6-SDK-STORE-BATCH-ADMISSION-INDEPENDENT-20261025', status: batch.status, report: batchReport, old_controls_rerun: 0, whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-AO-RERUN-LANGUAGE-20261025', status: language.status, report: languageReport, candidate: languageRun.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false },
  { request_id: 'W5-CONFIG-FIELD-EVIDENCE-SUCCESSOR-20261025', status: config.status, report: configReport, behavior_rerun: false, whole_clause_pass: false, cross_chat_message_sent: false },
]);
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); let update = false;
  if (['always-on/CONF/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.ao_rerun_language_20261025 = { report: languageReport, candidate: languageRun.candidate, status: language.status, whole_clause_pass: false }; update = true;
  }
  if (/^(cron|always-on)\/CONF\//.test(row.subrequirement_id)) {
    row.config_field_successor_20261025 = { report: configReport, status: config.status, whole_clause_pass: false }; update = true;
  }
  if (update) { replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++; }
}
assert.equal(linked, 8);
append('changes.jsonl', [{ id: 'W5-BATCH-RERUN-CONFIG-20261025', production: [], reports: [batchReport, languageReport, configReport], new_runs: 4, queue: 510, runs: 1050, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK batch independently0/2->2/2,new controls3/3,prior9 not rerun. AO public Manager rerun language en/zh-CN2/2 strict0/1370;execution/report prompts and native report retained. Config fields matched to existing named evidence,current source drift and fresh workspace residual explicit.1050 runs/510 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1050, coordination: 510, links: linked, config_sources: selected.length, anchors: anchors.length }));
