import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1660-historical-cases-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString(), reference = 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece';
const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/domains.tap';
const copy = join(root, 'domains.tap'); copyFileSync(original, copy);
const originalBytes = readFileSync(original), lines = originalBytes.toString().split('\n');
const selected = [
  { test: 'tests/extension/skills/render-skill-content.spec.ts', sources: ['src/extension/skills/renderSkillContent.ts'],
    names: ['skill root placeholder expands to the selected skill directory', 'skill root placeholder is safe for shell paths containing spaces and quotes',
      'escaped skill root placeholders remain literal in authoring guidance', 'skill content without the placeholder remains unchanged'],
    clauses: ['skills/CALL/BEHAVIOR', 'skills/ACTIVATION/BEHAVIOR', 'skills/UNI-01/BEHAVIOR'],
    covered: 'Pure render substitutes selected skill-root shell bytes with correct quote escaping, keeps escaped placeholder guidance literal and preserves unrelated content.',
    remaining: 'String rendering only, no shell execution, bundled helper correctness, external app or live provider proof.' },
  { test: 'tests/workflow/jsonl-workflow-event-store.spec.ts', sources: ['src/workflow/storage/JsonlWorkflowEventStore.ts', 'src/workflow/storage/InMemoryWorkflowEventStore.ts'],
    names: ['JSONL workflow EventStore preserves owner-bound event replay across a new provider instance', 'JSONL workflow EventStore atomically refuses duplicate run creation',
      'InMemory workflow EventStore keeps sequence cursors independent per run', 'JSONL workflow EventStore rejects a malformed or non-contiguous durable log'],
    clauses: ['workflow/PERSIST/BEHAVIOR', 'workflow/ENTITY/BEHAVIOR', 'workflow/UNI-03/BEHAVIOR', 'workflow/UNI-05/BEHAVIOR'],
    covered: 'Exact native store sources/tests retain original named replay/owner rejection, exclusive create, per-run sequence, malformed JSON/gap/unknown-event refusals.',
    remaining: 'WorkflowRun has the prior WF01 admitted-input repair and is outside exact source equality. Store create/read/append cases do not certify complete current runtime/import closure, fsync/crash or multi-process append locking.' },
  { test: 'tests/workflow/workflow-run.spec.ts', sources: [], methods: { file: 'src/workflow/runtime/WorkflowRun.ts', names: ['append', 'notify'] },
    names: ['notifies a read-only observer in committed order and isolates observer failures'],
    clauses: ['workflow/EXT/BEHAVIOR', 'workflow/UNI-03/BEHAVIOR'],
    covered: 'Exact original observer test and append/notify methods: five committed notifications in sequence and a synchronously throwing observer does not prevent completed run.',
    remaining: 'Selected methods only; WF01 changes elsewhere in class are retained and excluded. Original test does not mutate observer event or exercise asynchronous refusal despite its title. No current complete runtime acceptance.' },
];
const comparisons = new Map();
function compare(file) {
  if (comparisons.has(file)) return comparisons.get(file);
  const captured = execFileSync('git', ['show', reference + ':' + file]);
  const current = readFileSync(join(cwd, file)); assert.ok(current.equals(captured), file);
  const output = join(root, file); mkdirSync(dirname(output), { recursive: true }); copyFileSync(join(cwd, file), output);
  const result = { file, reference, copy: output, byte_equal: true }; comparisons.set(file, result); return result;
}
function methods(source, path, names) {
  const parsed = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const owner = parsed.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'WorkflowRun'); assert.ok(owner);
  return names.map(name => { const member = owner.members.find(node => node.name?.getText() === name); assert.ok(member); return { name, text: member.getText() }; });
}
const evidence = selected.map(item => {
  const selected_comparisons = [compare(item.test), ...item.sources.map(compare)];
  const anchors = item.names.map(name => { const index = lines.findIndex(line => /^ok \d+ - /.test(line) && line.endsWith(' - ' + name)); assert.ok(index >= 0, name); return { name, line: index + 1, text: lines[index] }; });
  let selected_methods;
  if (item.methods) {
    const file = item.methods.file, old = execFileSync('git', ['show', reference + ':' + file]).toString();
    const current = readFileSync(join(cwd, file), 'utf8');
    selected_methods = { file, reference, names: item.methods.names, captured: join(root, file),
      methods: methods(old, file, item.methods.names), current_whole_file_equal: current === old };
    assert.deepEqual(methods(current, file, item.methods.names), selected_methods.methods);
    mkdirSync(dirname(selected_methods.captured), { recursive: true }); writeFileSync(selected_methods.captured, old);
  }
  return { id: 'W5-1660-' + item.test.split('/').at(-1).replace(/\.spec\.ts$/, ''), source_run: 'W5-domains',
    source_ref: reference, original, copy, original_run_exit_code: 1, original_summary: '91 tests;86pass/2fail/3cancelled retained',
    behavioral_tests_rerun: false, test: item.test, assertions: item.names, clauses: item.clauses,
    comparisons: selected_comparisons, selected_methods, anchors, covered: item.covered, remaining: item.remaining,
    report: 'reviews/historical-cases-1660.md', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
});
const clausePath = join(base, 'clauses.jsonl'), clauseLines = readFileSync(clausePath, 'utf8').trim().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/historical-cases-1660.jsonl') + '\n+' + evidence.map(JSON.stringify).join('\n+') + '\n';
for (const line of clauseLines) {
  const row = JSON.parse(line), attached = evidence.filter(item => item.clauses.includes(row.subrequirement_id));
  if (!attached.length) continue;
  row.historical_cases_1660 = { evidence: attached, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '*** Update File: ' + clausePath + '\n@@\n-' + line + '\n+' + JSON.stringify(row) + '\n';
}
patch += '*** End Patch'; execFileSync('apply_patch', [], { input: patch, stdio: ['pipe', 'inherit', 'inherit'] });
assert.ok(readFileSync(copy).equals(originalBytes)); assert.ok(readFileSync(original).equals(originalBytes));
const receipt = { run_id: 'W5-1660-historical-cases-' + (process.argv[2] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, classification: 'EXACT_SELECTED_HISTORICAL_CASE_REUSE',
  behavioral_tests_rerun: false, selected_names: 9, whole_clause_pass: false, artifact: join(root, 'receipt.json') };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
const runsPath = join(base, 'runs.jsonl'), runs = readFileSync(runsPath, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id)); writeFileSync(runsPath, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
