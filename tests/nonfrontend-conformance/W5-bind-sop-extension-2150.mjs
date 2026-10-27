import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2150-sop-extension-' + (process.argv[2] ?? 'a');
assert.ok(!existsSync(root)); mkdirSync(root);
const started_at = new Date().toISOString(), read = path => readFileSync(path, 'utf8');
const jsonl = path => read(path).trim().split('\n').map(JSON.parse);
const runs = jsonl(join(base, 'runs.jsonl')), local = jsonl(join(base, 'reviews/local-obligations-0503.jsonl'));
function cases(path) {
  return new Map(ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true).statements
    .filter(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression))
    .map(node => [node.expression.arguments[0]?.text, node.getText()]));
}
const selected = ['W5-0533-host-readiness-stop', 'W5-0533-host-readiness-failure-manifest',
  'W5-0533-installed-host-original-receipt', 'W5-0533-installed-node-executor'].map(id => {
  const entry = local.find(row => row.id === id); assert.ok(entry);
  const run = runs.find(row => row.run_id === entry.run_id); assert.ok(run); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  const current = cases(join(cwd, entry.test)), captured = cases(join(run.cwd, entry.test));
  for (const name of entry.assertions) { assert.equal(current.get(name), captured.get(name)); assert.ok(run.passing.some(line => line.endsWith(name))); }
  const source_comparisons = entry.source.map(file => {
    const captured = join(run.cwd, file); assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(captured)), file);
    return { file, captured, byte_equal: true };
  });
  return { entry_id: id, run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
    test: entry.test, assertions: entry.assertions, source_comparisons, selected_test_ast_equal: true };
});
const anchors = [
  ['src/sop/execution/SopExecutionHost.ts', '    await this.client.preflight();'],
  ['src/sop/execution/SopExecutionHost.ts', '    await Promise.all([...this.active.values()].map(value => value.promise));'],
  ['src/sop/execution/SopExecutionHost.ts', '    const body = { ...result, requestId: `${call.id}:${call.attempt}:result`, leaseToken: call.lease.token };'],
  ['src/sop/execution/createSopNodeExecutor.ts', '    await options.validate?.(call);'],
  ['src/sop/execution/createSopNodeExecutor.ts', '        metadata: { sopRunId: call.runId, sopCallId: call.id, sopAttempt: call.attempt },'],
  ['src/sop/execution/createSopNodeExecutor.ts', '      await handle.dispose();'],
].map(([file, text]) => {
  const line = read(join(cwd, file)).split('\n').indexOf(text) + 1; assert.ok(line > 0); return { file, line, text };
});
const entry = { subrequirement_id: 'sop/EXT/BEHAVIOR', selected_evidence: selected, source_anchors: anchors,
  backend_responsibilities: [
    { duty: 'EXT', owner: 'SopExecutionHost', evidence: selected[1].entry_id,
      covered: 'Actual structural dependency and original borrowed client identity; preflight/health before claim. Full W1 assembly graph remains separate.' },
    { duty: 'IN', owner: 'createSopNodeExecutor', evidence: selected[3].entry_id,
      covered: 'Validation before session creation; supported originalQuery prompt and explicit model selection. Generic template/inline attachment variants not accepted.' },
    { duty: 'STATE', owner: 'installed Runtime scheduler and SopExecutionClient', evidence: selected[2].entry_id,
      covered: 'Exact original lease/request receipt retry, same-sink original call/run observations, cold query/scope refusal without leaf replay.' },
    { duty: 'SESSION', owner: 'createSopNodeExecutor original returned handle', evidence: selected[3].entry_id,
      covered: 'Original call/run/attempt and derived turn metadata reach injected AgentHandle submit; original handle disposed once.' },
    { duty: 'RESOURCE', owner: 'SopExecutionHost and original injected node session', evidence: selected[0].entry_id,
      covered: 'Shared readiness/disposal ownership waits admitted request; no late claim after stop. Successful node session disposal is separate; failed cleanup and permanently pending dependencies remain unproved.' },
  ],
  covered: 'Four exact already-counted names map Host dependency/readiness, original installed receipt/state and node input/session/resource duties to concrete backend owners without rerunning services.',
  remaining: 'v4 selected leaf/session remains injected; current full Gateway/AgentLoop import closure, v3 full operation inventory, inline attachment/template variants, exceptional node-session cleanup, external model/account and automatic transcript-lock recovery are not inferred. Original red/skip/fixture results preserved.',
  behavioral_tests_rerun: false, report: 'reviews/sop-extension-reuse-2150.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
const original = lines.find(line => JSON.parse(line).subrequirement_id === entry.subrequirement_id); assert.ok(original);
const row = JSON.parse(original); entry.original_remaining_preserved = row.remaining; row.sop_extension_reuse_2150 = entry;
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/sop-extension-reuse-2150.jsonl') + '\n+' + JSON.stringify(entry)
  + '\n*** Update File: ' + file + '\n@@\n-' + original + '\n+' + JSON.stringify(row) + '\n*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8' }));
const receipt = { run_id: 'W5-2150-sop-extension-reuse-' + (process.argv[2] ?? 'a'), author: 'W5', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, classification: 'EXACT_SELECTED_SOP_BACKEND_RESPONSIBILITY_REUSE',
  artifact: join(root, 'receipt.json'), rows: 1, unique_names: selected.length, attachments: selected.length,
  behavioral_tests_rerun: false, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(join(base, 'runs.jsonl'), [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt));
