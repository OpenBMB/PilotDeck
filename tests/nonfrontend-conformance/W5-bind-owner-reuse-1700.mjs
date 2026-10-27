import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const suffix = process.argv[2] ?? 'a';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1700-owner-reuse-' + suffix;
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString(), read = file => readFileSync(file, 'utf8');
const jsonl = file => read(file).trim().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), local = jsonl(join(base, 'reviews/local-obligations-0503.jsonl'));
const definitions = [];
function add(module, keys, ids, covered, remaining) {
  for (const key of keys.split(' ')) definitions.push({ subrequirement_id: module + '/' + key + '/BEHAVIOR', ids, covered, remaining });
}
add('sop', 'PROJECTION UNI-02 UNI-06 UNI-08', ['W5-0533-sop-observation', 'W5-0533-installed-host-original-receipt'],
  'Original native revisions1/2 and actual installed HTTP Host claimed/submitted records reach selected original sink with exact session/run/call identity. Cold owner/client status/modelContext/result/events and stale CAS do not add records or effects.',
  'Reuses same live sink. No fresh-sink durable historic completeness or cross-domain total ordering; installed Host leaf is injected. Native observation test checks bytes/mtime, HTTP query test checks effect/request/record counts.');
add('sop', 'CONF RUNTIME UNI-04', ['W5-0533-sop-config-consumer', 'W5-0533-host-readiness-failure-manifest', 'W5-0533-installed-node-executor'],
  'Config consumer selects managed v4 paths/defaults and rejects incompatible profiles; structural Host manifest binds original borrowed client; installed runtime node executor validates scope and selects original model/run/call/attempt, disposes original injected session once.',
  'Parser/structural manifest and installed service with injected node session only. Current Gateway boot/AgentLoop files have separate captured evidence and are excluded from exact equality.');
add('sop', 'UNI-01 UNI-03 UNI-05 UNI-07', ['W5-0533-host-readiness-stop', 'W5-0533-installed-host-original-receipt', 'W5-0533-killed-installed-scheduler'],
  'Original Host start/dispose promise identity, held readiness drain/no late effect; installed submit lost response retries exact lease/request with one effect. Actual killed installed scheduler reopens original SQLite, retains unknown/no retry, wrong lease refusal and accepts only original late receipt idempotently.',
  'Controlled scheduler clock and injected Host leaf; actual scheduler SIGKILL does not imply automatic AgentLoop/transcript-lock recovery. Installed Python bytes were compared in prior prepared-runtime receipt, not installed again.');
add('plugins', 'ENTITY UNI-01 UNI-03 UNI-05 UNI-07', ['W5-0533-plugin-observation'],
  'Original Registry publishes generations1/2, acquired lease retains old plugin identity while list exposes replacement. Retirement waits original lease, disposes old once, repeated dispose disposes next once.',
  'Registry in-process lifecycle only. No full Runtime staging/config/resource composition, external hooks, crash recovery or durable activation history.');
add('plugins', 'PROJECTION UNI-02 UNI-06 UNI-08', ['W5-0533-plugin-observation'],
  'Original observation emits publish1/2 and confirmed retirement only after lease release; list leaves same live sink records unchanged.',
  'Same selected live sink only. Test does not assert a fresh-sink history service or cross-domain ordering, and does not exercise arbitrary observation callback failure.');
add('skills', 'ENTITY UNI-01 UNI-03 UNI-05 UNI-07', ['W5-0533-skills-native-import', 'W5-0533-skills-migration-dry-run'],
  'Native filesystem copy/symlink/project scope, cold list/scan mtime stability, symlink deletion preserves source, copied deletion removes original destination; migration dry-run writes nothing and repeated cold migration reports destination conflict.',
  'No bundled helper execution, remote correctness, interrupted migration recovery, every pagination/filter variant or automatic session contribution lease proof.1530 migration modes and1670 Gateway observation remain separate bounded records.');
function cases(file) {
  return new Map(ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]));
}
const selected = new Map();
function select(id) {
  if (selected.has(id)) return selected.get(id);
  const entry = local.find(row => row.id === id); assert.ok(entry, id);
  const run = runs.find(row => row.run_id === entry.run_id); assert.ok(run); assert.ok([0, 1].includes(run.exit_code)); assert.deepEqual(run.drift, []);
  const current = cases(join(cwd, entry.test)), captured = cases(join(run.cwd, entry.test));
  for (const name of entry.assertions) { assert.equal(current.get(name), captured.get(name)); assert.ok(run.passing.some(line => line.endsWith(name))); }
  const comparisons = entry.source.map(source => {
    const file = source.replace(/:\d+$/, '');
    let captured = join(run.cwd, file), installed;
    if (id === 'W5-0533-killed-installed-scheduler') {
      const receipt = JSON.parse(read('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-host-reuse-a/receipt.json'));
      const comparison = receipt.pythonComparisons.find(row => row.file === file); assert.ok(comparison, file);
      captured = comparison.copy; installed = comparison.installed;
      assert.ok(readFileSync(installed).equals(readFileSync(captured)), file);
    }
    assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(captured)), file);
    return { file, captured, installed, byte_equal: true };
  });
  const result = { entry_id: id, ledger: 'reviews/local-obligations-0503.jsonl', run_id: run.run_id,
    artifact: run.artifact, candidate: run.candidate, test: entry.test, assertions: entry.assertions,
    selected_test_ast_equal: true, source_comparisons: comparisons, run_exit_code: run.exit_code,
    mixed_run_limit: run.exit_code ? 'Only selected passing names reused; original other failure remains excluded.' : undefined };
  selected.set(id, result); return result;
}
const clausePath = join(base, 'clauses.jsonl'), clauses = jsonl(clausePath);
const evidence = definitions.map(item => {
  const row = clauses.find(row => row.subrequirement_id === item.subrequirement_id); assert.ok(row);
  return { subrequirement_id: item.subrequirement_id, selected_evidence: item.ids.map(select), covered: item.covered,
    remaining: item.remaining, original_remaining_preserved: row.remaining, behavioral_tests_rerun: false,
    report: 'reviews/owner-exact-reuse-1700.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
});
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/owner-exact-reuse-1700.jsonl') + '\n+' + evidence.map(JSON.stringify).join('\n+') + '\n';
for (const item of evidence) {
  const row = clauses.find(row => row.subrequirement_id === item.subrequirement_id), old = JSON.stringify(row);
  row.owner_exact_reuse_1700 = item;
  patch += '*** Update File: ' + clausePath + '\n@@\n-' + old + '\n+' + JSON.stringify(row) + '\n';
}
patch += '*** End Patch'; execFileSync('apply_patch', [], { input: patch, stdio: ['pipe', 'inherit', 'inherit'] });
const receipt = { run_id: 'W5-1700-owner-exact-reuse-' + suffix, author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, artifact: join(root, 'receipt.json'), classification: 'EXACT_SELECTED_OWNER_CASE_REUSE',
  behavioral_tests_rerun: false, rows: evidence.length, unique_cases: selected.size,
  attachments: evidence.reduce((sum, item) => sum + item.selected_evidence.length, 0), whole_clause_pass: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(join(base, 'runs.jsonl'), [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
