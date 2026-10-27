import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const suffix = process.argv[2] ?? 'a', root = join(artifacts, 'r1690-sop-reuse-' + suffix);
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString();
const read = file => readFileSync(file, 'utf8');
const oldSop = JSON.parse(read(join(artifacts, 'r0533-sop-reuse-a/receipt.json')));
const oldHost = JSON.parse(read(join(artifacts, 'r0533-host-reuse-a/receipt.json')));
const resume = oldSop.evidence.find(row => row.id === 'sop-resume-recovery');
const sqlite = oldSop.evidence.find(row => row.id === 'sop-v4-sqlite');
const clauseIds = names => names.map(name => 'sop/' + name + '/BEHAVIOR');
const selected = [
  { id: 'resume-intent', original: resume, comparisons: resume.comparisons, names: resume.assertions,
    clauses: clauseIds(['WAIT', 'ENTITY', 'TYPES', 'UNI-03', 'UNI-05', 'UNI-07']),
    covered: 'Original injected Runtime 409 permits a corrected request after cold store construction; 408 keeps original intent and refuses corrected request. Mismatched success requestId preserves exact intent, cold retry sends identical wire body, duplicate response adds no request.',
    remaining: 'Injected fetch and new store instance only. No process kill or network delivery proof; these three selected names do not establish all waitId/node/assignee or revision guards.' },
  { id: 'sqlite-owner', original: sqlite, comparisons: sqlite.comparisons,
    names: [...sqlite.assertions, 'test_approval_empty_foreach_and_strict_config'],
    clauses: clauseIds(['WAIT', 'ENTITY', 'UNI-01', 'UNI-03', 'UNI-05', 'UNI-07']),
    covered: 'Native SQLite owner:1000-item bounded admission and reopening same database; invalid foreach concurrency rolls back events/call transition; expired lease cannot retry, wrong lease and other project refuse, original late receipt reconciles. Approval refuses wrong subject and permits configured owner, with no worker claim before approval.',
    remaining: 'Original Python ExecutionService profile, controlled clock and in-process database reopen. No actual Host effect or automatic crash recovery; approval case does not assert every malformed wait identifier.' },
  { id: 'host-owner', original: oldHost, comparisons: oldHost.comparisons.filter(row => row.file !== 'tests/sop/protocol-remediation-B.spec.ts'),
    names: oldHost.anchors.slice(0, 5).map(row => row.name),
    clauses: clauseIds(['TYPES', 'UNI-01', 'UNI-03', 'UNI-04', 'UNI-07']),
    covered: 'Original Host with injected client request: lost submit response retries identical body with one leaf effect; shutdown submits result_unknown. Client refuses unknown fields, awaits async binding before run creation, and node executor awaits binding before creating session.',
    remaining: 'Injected transport/leaf and selected source files only. Shutdown test asserts unknown receipt but does not independently count every replay. Full Gateway/provider/import closure and actual HTTP integration are excluded from this binding.' },
];
const evidence = selected.map(item => {
  assert.ok(readFileSync(item.original.original).equals(readFileSync(item.original.copy)));
  assert.equal(statSync(item.original.original).mtime.toISOString(), item.original.original_mtime);
  for (const comparison of item.comparisons) {
    assert.equal(comparison.byte_equal, true);
    assert.ok(readFileSync(join(cwd, comparison.file)).equals(readFileSync(comparison.copy)), comparison.file);
  }
  const lines = read(item.original.copy).split('\n');
  const anchors = item.names.map(name => {
    const index = lines.findIndex(line => line.startsWith(name + ' (') && line.endsWith(' ... ok') || /^ok \d+ - /.test(line) && line.endsWith(' - ' + name));
    assert.ok(index >= 0, name); return { name, line: index + 1, text: lines[index] };
  });
  return { id: 'W5-1690-' + item.id, source_run: item.id === 'sqlite-owner' ? 'W5-python-isolated' : 'W5-sop-enabled',
    original: item.original.original, copy: item.original.copy, original_mtime: item.original.original_mtime,
    comparisons: item.comparisons, assertions: item.names, anchors, clauses: item.clauses,
    covered: item.covered, remaining: item.remaining, behavioral_tests_rerun: false,
    report: 'reviews/sop-exact-reuse-1690.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
});
const clausePath = join(base, 'clauses.jsonl'), lines = read(clausePath).trim().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/sop-exact-reuse-1690.jsonl') + '\n+' + evidence.map(JSON.stringify).join('\n+') + '\n';
let bound_rows = 0, attachments = 0;
for (const line of lines) {
  const row = JSON.parse(line), attached = evidence.filter(item => item.clauses.includes(row.subrequirement_id));
  if (!attached.length) continue;
  bound_rows++; attachments += attached.length;
  row.sop_exact_reuse_1690 = { evidence: attached, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '*** Update File: ' + clausePath + '\n@@\n-' + line + '\n+' + JSON.stringify(row) + '\n';
}
patch += '*** End Patch'; execFileSync('apply_patch', [], { input: patch, stdio: ['pipe', 'inherit', 'inherit'] });
const receipt = { run_id: 'W5-1690-sop-exact-reuse-' + suffix, author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, artifact: join(root, 'receipt.json'),
  classification: 'EXACT_SELECTED_SOP_WAIT_OWNER_REUSE', behavioral_tests_rerun: false,
  selected_names: evidence.reduce((sum, item) => sum + item.assertions.length, 0), bound_rows, attachments,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
const runsPath = join(base, 'runs.jsonl'), runs = read(runsPath).trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(runsPath, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
