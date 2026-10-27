import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const names = ['automation-gateway-observation-2890', 'cron-gateway-controls-2920', 'ao-gateway-controls-2950'];
const entries = names.map(name => JSON.parse(read(join(base, 'reviews/' + name + '.jsonl')).trim()));
const runs = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
for (const entry of entries) { const run = runs.find(row => row.run_id === entry.run_id); assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 1); assert.equal(entry.focused_type_diagnostics, 0); assert.ok(existsSync(entry.artifact)); }
const mappings = [
  { id: 'cron/UNI-02/BEHAVIOR', entry: 0, covered: 'Actual public runtime-live source/query resolves shared native Cron/AO observations with projected authorization scope;original1510 remains direct sink evidence.' },
  { id: 'cron/UNI-06/BEHAVIOR', entry: 0, covered: 'Public query projects original records without changing native sink/history;fresh Gateway unavailable matches process-local limitation.' },
  { id: 'cron/UNI-08/BEHAVIOR', entry: 0, covered: 'Actual public query foreign session/project boundaries and memory durability/no cold old facts checked.' },
  { id: 'always-on/UNI-02/BEHAVIOR', entry: 0, covered: 'Original execute/report native phase facts reach same public runtime-live query;AO producer has settled-only events.' },
  { id: 'always-on/UNI-06/BEHAVIOR', entry: 0, covered: 'Approved public projection retains exact event identity and session/root substitution without storage mutation.' },
  { id: 'always-on/UNI-08/BEHAVIOR', entry: 0, covered: 'Public source memory/process-local boundary and fresh unavailable/no replay verified.' },
  { id: 'cron/UNI-05/BEHAVIOR', entry: 1, covered: 'Actual Gateway update/run-now/stop preserves task/session/revision/child/run/native history identities across fresh owner read.' },
  { id: 'cron/UNI-07/BEHAVIOR', entry: 1, covered: 'Original public stop by exact runId waits admitted abort/turn/close and native stopped settlement while parent remains intact.' },
  { id: 'always-on/UNI-05/BEHAVIOR', entry: 2, covered: 'Actual Gateway apply/abort forwards exact parent/.apply child/session;native cycle uncertainty precedes dispatch and remains cold.' },
  { id: 'always-on/UNI-07/BEHAVIOR', entry: 2, covered: 'Original apply lock/override/session and admitted abort cleanup drained;fresh unknown cycle refuses replay.' },
];
const entry = { id: 'W5-2970-AUTOMATION-EXACT-REUSE', status: 'EXACT_NAMED_EVIDENCE_REUSE', report: 'reviews/automation-exact-reuse-2970.md',
  reused_runs: entries.map(row => row.run_id), mappings: mappings.map(row => ({ ...row, evidence_id: entries[row.entry].id })), behavioral_tests_added: 0,
  remaining: 'No added behavior/count or whole-clause acceptance. Public observation remains memory/process-local and redaction projection;controlled turn facade not physical AgentLoop/model execution. Snapshot scope/2920 W3 current dependency drift retained.2830 bundle overlap remains OPEN;W4 task2720 consumer accepted separately,2650 provider dual-failure awaits W3 repair/W2 review. Linux constrained sandbox exact prerequisite pending;Windows user-excluded/not-tested. Actual OS signal/native Python/Web watcher lifecycle belongs to W6/W3,668 controlled host evidence bounded.',
  selected_w5_green_names: 317, bounded_w6_groups: 54, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Exact Automation Evidence Reuse 2970\n\nTen targeted clause attachments reuse three already-executed native public Gateway assertions;no runner/recount.\n\n' + mappings.map(row => row.id + ': ' + row.covered + ' Run ' + entries[row.entry].run_id).join('\n\n') + '\n\n' + entry.remaining + '\n\n317 selected W5/54 bounded W6 groups/historical41 reds31 findings unchanged. Goal active.\n');
const clauses = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before), mapping = mappings.find(item => item.id === row.subrequirement_id); if (!mapping) continue;
  assert.ok(!row.automation_exact_reuse_2970); row.automation_exact_reuse_2970 = { evidence: entries[mapping.entry], covered: mapping.covered, report: entry.report,
    original_remaining_preserved: row.remaining, whole_clause_pass: false }; replace(clauses, before, JSON.stringify(row)); count++; }
assert.equal(count, 10);
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, behavioral_tests_added: 0, clause_attachments: count, selected_w5_green_names: 317, bounded_w6_groups: 54, whole_clause_pass: false });
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ reused_runs: 3, attachments: count, new_tests: 0 }));
