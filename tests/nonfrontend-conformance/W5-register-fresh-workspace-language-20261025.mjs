import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-fresh-workspace-language-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1050); assert.equal(rows('coordination-requests.jsonl').length, 510);
const run = json(join(root, 'receipt.json')), types = json(join(root, 'focused-types-3810.json')), files = json(run.candidate).files;
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))), file);
const log = read(run.artifact), diagnostics = log.split('\n').filter(line => line.startsWith('# {"language":')).map(line => JSON.parse(line.slice(2)));
assert.equal(diagnostics.length, 2);
for (const item of diagnostics) {
  assert.equal(item.prepared, 1); assert.equal(item.nativeCopyStrategy, 'clonefile');
  assert.equal(item.originalSourceBytesAndNsMtimePreserved, true); assert.equal(item.workspaceRetainedAfterStop, true);
  assert.equal(item.schedulerStarted, false); assert.equal(item.modelCalls, 0);
}
const report = 'reviews/ao-fresh-workspace-language-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_PUBLIC_RERUN_FRESH_NATIVE_WORKSPACE_LANGUAGE', run, focused_types: types, captured_inputs: files.length, diagnostics,
  covered: 'Parsed en/zh-CN each reaches actual public Manager.rerunPlan and original workspace-phase prompt,exact English/Chinese first line,project/plan identity and project cwd. Actual always_on_prepare_workspace tool selects native snapshot-copy and copies owned source via macOS clonefile once. Original Fire creates fresh-cycle and state pointer,then execution/report use copied file and snapshot cwd. Actual report tool commits report;plan completed,cycle links original plan,and three sessions close in order with overrides removed. Source bytes/ns mtime preserved,native discovery lock absent,workspace intentionally retained after stop.',
  reuse: 'Complements earlier discovery0705,apply final-b and reused-workspace rerun2/2. New suffix fills explicitly identified fresh-workspace language/creation branch without rerunning those scenes. Execution/report language exact first lines established in separate immediately preceding rerun evidence;new suffix checks language character branch plus identity/content.',
  limits: 'Native macOS snapshot copy and direct public Manager controls;controlled Gateway terminal stream,no model/AgentLoop/provider. Manager scheduler not started;this is rerun workspace/execute/report,not fresh scheduled discovery/create-plan pipeline. Git-worktree/automatic selection,copy failure,large-source cap and physical Session release not covered. Retained workspace is not disposal failure. No production edit or all configuration combinations/full lifecycle acceptance. Windows USER_EXCLUDED_NOT_TESTED;W4 exact review pending.',
  remaining_local: 'Fresh scheduled discovery/create-plan -> new workspace -> execute/report is still distinct from rerun. Shared durable automation query source/gap semantics,AO dead-owner policy and other original owner/environment requirements remain per existing index;these two greens do not establish local exhaustion.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, row) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# AO Fresh Workspace Language Consumer\n\n' + [evidence.status, evidence.covered, evidence.reuse, evidence.limits, evidence.remaining_local,
  '2/2 strict0/1370;' + files.length + ' frozen current-equal inputs.1051 runs/511 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. Original reds retained;no cross-chat send,production edit,build/install or provider call.'
].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-FRESH-WORKSPACE-LANGUAGE-20261025', status: evidence.status, report,
  candidate: run.candidate, independent_review: 'PENDING_W4', whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['always-on/CONF/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_fresh_workspace_language_20261025 = { report, candidate: run.candidate, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 5);
const configFile = join(base, 'reviews/config-field-evidence-successor-20261025.json');
const config = json(configFile); config.fresh_workspace_followup = { report, status: evidence.status, candidate: run.candidate,
  supersedes: 'Fresh workspace-phase language/source-only residual is now author-executed en/zh-CN2/2 through public rerun;scheduled discovery/create-plan pipeline remains distinct.', whole_clause_pass: false };
replace(configFile, read(configFile).trimEnd(), JSON.stringify(config, null, 2));
const configMd = join(base, 'reviews/config-field-evidence-successor-20261025.md'), configFirst = read(configMd).split('\n')[0];
replace(configMd, configFirst, configFirst + '\n\n2026-10-25 follow-up:ao-fresh-workspace-language-20261025.md fills fresh workspace prompt/creation residual below via public rerun en/zh-CN2/2 strict0/1370. Historical residual text retained;fresh scheduled discovery/create-plan pipeline still distinct.');
append('changes.jsonl', { id: 'W5-AO-FRESH-WORKSPACE-LANGUAGE-20261025', production: [], report, runs: 1051, coordination: 511, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO public rerun fresh workspace language en/zh-CN2/2 strict0/1370:native snapshot-copy clonefile,three original phase identities/report/cycle linkage and source bytes/ns mtime preserved;retained snapshot explicit. Earlier SDK batch independent0/2->2/2,new controls3/3 and reused-workspace language2/2 registered.1051 runs/511 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1051, coordination: 511, links: linked, captured: files.length }));
