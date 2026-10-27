import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2240-known-defect-repair-a';
const read = file => readFileSync(file, 'utf8');
const jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), defects = jsonl(join(base, 'defects.jsonl'));
assert.equal(read(join(root, 'type-diagnostics.log')), '');
const groups = [
  { ids: ['W5-CR-14'], runs: ['cron-disabled-tick-b'], files: ['src/cron/runtime/CronRuntime.ts'], behavior: 'Disabled public manual tick returns without scheduler dispatch.' },
  { ids: ['W5-WF-02'], runs: ['workflow-dispose-refusal-c'], files: ['src/workflow/runtime/WorkflowRun.ts'], behavior: 'Dispose seals admission, captures original cancellation refusal including undefined, then waits execution/start before rejecting original reason and clearing deadline.' },
  { ids: ['W5-AO-16', 'W5-AO-17', 'W5-AO-18'], runs: ['ao-apply-settlement-e', 'ao-rerun-prelude-c', 'ao-discovery-missing-claim-c'], files: ['src/always-on/runtime/DiscoveryFire.ts'], behavior: 'Absent final apply settlement becomes unknown without apply_completed. Missing plan claim or cycle after addPlan prevents execution and takes existing failure/report path; no distributed atomic claim is inferred.' },
  { ids: ['W5-AO-19', 'W5-AO-20'], runs: ['ao-native-signal-c', 'ao-signal-refusal-d'], files: ['src/always-on/runtime/DiscoveryScheduler.ts'], behavior: 'Scheduler owns pending native watcher signal promises, handles rejection and awaits them after admission stops.' },
  { ids: ['W5-AO-21'], runs: ['ao-workspace-persistence-d', 'ao-discovery-workspace-d', 'ao-discovery-link-d'], files: ['src/always-on/runtime/DiscoveryFire.ts'], behavior: 'Failure classifier accepts unknown and reads code only on non-null objects; undefined refusals keep original workspace failure classification.' },
];
const historical = [], selected = [];
for (const group of groups) {
  group.receipts = group.runs.map(suffix => {
    const run = runs.find(row => row.run_id === 'W5-0503-' + suffix); assert.ok(run, suffix);
    assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
    for (const file of group.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(run.cwd, file))), file);
    const test = run.command.at(-1); assert.ok(readFileSync(join(cwd, test)).equals(readFileSync(join(run.cwd, test))), test);
    return { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, cwd: run.cwd,
      started_at: run.started_at, finished_at: run.finished_at, test, passing: run.passing };
  });
  for (const id of group.ids) {
    const defect = defects.find(row => row.id === id); assert.equal(defect.status, 'OPEN_CONFIRMED');
    for (const name of defect.assertions) assert.ok(group.receipts.some(run => run.passing.some(line => line.endsWith(name))), name);
    const original = runs.find(row => row.run_id === defect.first_red); assert.equal(original.exit_code, 1);
    const files = [original.artifact, original.candidate, join(original.cwd, defect.test)];
    const preserved = files.map(file => {
      const copy = join(root, 'preserved', id, file === original.artifact ? 'test.log' : file === original.candidate ? 'candidate.json' : 'original-test.ts');
      assert.ok(!existsSync(copy)); mkdirSync(dirname(copy), { recursive: true }); copyFileSync(file, copy);
      return { original: file, copy, mtime: statSync(file).mtimeMs };
    });
    historical.push({ id, first_red: defect.first_red, preserved });
    selected.push({ id, assertions: defect.assertions, receipts: group.receipts });
  }
}
const production = [...new Set(groups.flatMap(group => group.files))].map(file => {
  const copy = join(root, 'candidate', file); mkdirSync(dirname(copy), { recursive: true }); copyFileSync(join(cwd, file), copy);
  return { file, copy };
});
const report = { id: 'W5-2240-known-defect-repair', authorization: 'User13:34 reaffirmed original R4 production repair priority',
  status: 'AUTHOR_REPAIRED_PENDING_W4_REVIEW', groups, selected, historical, production,
  type_diagnostics: join(root, 'type-diagnostics.log'), focused_dependency_diagnostics: 0,
  pt01: { status: 'OPEN_CONFIRMED_OWNER_REPAIR_REQUESTED', request: 'W5-PT01-1334-HOST-CACHE-REPAIR', file: 'src/agent/modules/capability/hostPlanTodoPort.ts', owner: 'W3 capability/module consumer', cross_owner_edit: false },
  queued_w6: ['W6-CONFIG-UPDATE-SEARCH-554', 'W6-544-evidence-only'],
  previous_checkpoint: 'W5-0533-continuation-validation-ed', previous_green_names: 241,
  selected_repair_names: new Set(selected.flatMap(row => row.assertions)).size,
  report: 'reviews/known-defect-repair-2240.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/known-defect-repair-2240.jsonl') + '\n+' + JSON.stringify(report) + '\n';
for (const file of ['defects.jsonl', 'clauses.jsonl']) {
  patch += '*** Update File: ' + join(base, file) + '\n';
  for (const line of read(join(base, file)).trimEnd().split('\n')) {
    const row = JSON.parse(line);
    if (file === 'defects.jsonl') {
      const item = selected.find(item => item.id === row.id); if (!item) continue;
      row.status = 'FIXED_PENDING_REVIEW'; row.repair_evidence_2240 = item;
      row.independent_review = 'W4_REVIEW_REQUESTED_2240';
    } else {
      const ids = selected.filter(item => defects.find(defect => defect.id === item.id).evidence.clauses.includes(row.subrequirement_id));
      if (!ids.length) continue;
      row.known_defect_repair_2240 = { report: report.report, evidence: ids, original_remaining_preserved: row.remaining, whole_clause_pass: false };
    }
    patch += '@@\n-' + line + '\n+' + JSON.stringify(row) + '\n';
  }
}
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
const request = { request_id: 'W5-2240-W4-KNOWN-DEFECT-REPAIR', status: 'EVIDENCE_READY_PENDING_W4_REVIEW', owner: 'W4',
  defects: selected.map(row => row.id), report: report.report, evidence: 'reviews/known-defect-repair-2240.jsonl', candidate: root,
  required_review: 'Independently rerun unchanged original counterexamples against frozen candidate closure; retain original first reds. Review missing-claim refusal and no false success, native watcher drain/rejection, failed Workflow disposal drain and original falsy rejection. PT01 stays W3 owner request.',
  cross_chat_message_sent: false, whole_clause_pass: false };
patch += '*** Update File: ' + coordination + '\n@@\n-' + last + '\n+' + last + '\n+' + JSON.stringify(request) + '\n*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8' }));
writeFileSync(join(root, 'receipt.json'), JSON.stringify(report, null, 2) + '\n');
