import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
const startedAt = new Date().toISOString();
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-sop-reuse-a'; assert.ok(!existsSync(root)); mkdirSync(root);
const source = 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece';
const groups = [
  { id: 'sop-v4-sqlite', old_run: 'W5-python-isolated', log: 'W5-python-isolated.log',
    files: ['packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py', 'packages/sop-runtime/src/staffdeck_sop_runtime/storage.py', 'packages/sop-runtime/tests/test_execution_v4.py'],
    assertions: ['test_1000_items_restart_pagination_events_and_global_limit', 'test_nested_empty_foreach_and_transaction_rollback', 'test_unknown_lease_no_replay_cancel_and_scope'],
    clauses: ['sop/PERSIST/BEHAVIOR', 'sop/LIFE/BEHAVIOR'], covered: 'Original SQLite restart/pagination/global admission, transaction rollback and expired-lease unknown/no retry/scope assertions. Local Python source profile; no actual Host effect.' },
  { id: 'sop-resume-recovery', old_run: 'W5-sop-enabled', log: 'W5-sop-enabled.log',
    files: ['src/sop/staffdeck/PortableSopRuntimeClient.ts', 'src/sop/staffdeck/SopStateStore.ts', 'tests/sop/portable-sop-resume-recovery.spec.ts'],
    assertions: ['resume recovery distinguishes Runtime rejection (409) from uncertain delivery', 'resume recovery distinguishes Runtime rejection (408) from uncertain delivery', 'resume rejects mismatched success requestId and cold recovery replays the original command'],
    clauses: ['sop/CALL/BEHAVIOR', 'sop/PERSIST/BEHAVIOR'], covered: 'Original injected Runtime definite rejection versus uncertain delivery and exact original command cold recovery/duplicate assertions; not actual HTTP/SIGKILL.' },
];
const evidence = [];
for (const group of groups) {
  const comparisons = [];
  for (const file of group.files) {
    const saved = spawnSync('git', ['show', source + ':' + file], { cwd, encoding: 'buffer' }); assert.equal(saved.status, 0);
    assert.ok(saved.stdout.equals(readFileSync(file)), file);
    const output = join(root, file); mkdirSync(dirname(output), { recursive: true }); copyFileSync(file, output);
    comparisons.push({ file, source, byte_equal: true, copy: output });
  }
  const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/' + group.log;
  const log = readFileSync(original, 'utf8'); const lines = log.split('\n');
  const anchors = group.assertions.map(name => {
    const index = lines.findIndex(line => group.id === 'sop-v4-sqlite' ? line.startsWith(name + ' ') && line.endsWith(' ... ok') : /^ok \d+ - /.test(line) && line.endsWith(name));
    assert.ok(index >= 0, name); return { name, line: index + 1, text: lines[index] };
  });
  const copy = join(root, group.log); copyFileSync(original, copy); assert.ok(readFileSync(original).equals(readFileSync(copy)));
  evidence.push({ ...group, comparisons, anchors, original, copy, original_mtime: statSync(original).mtime.toISOString() });
}
const receipt = { run_id: 'W5-0533-sop-exact-reuse', author: 'W5', started_at: startedAt, finished_at: new Date().toISOString(), cwd,
  command: [process.execPath, 'tests/nonfrontend-conformance/W5-reuse-sop-0533.mjs'], exit_code: 0,
  artifact: join(root, 'receipt.json'), classification: 'EXISTING_NAMED_EVIDENCE_SOURCE_EQUALITY', behavioral_tests_rerun: false, evidence, whole_clause_pass: false };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
const path = join(base, 'runs.jsonl'); const runs = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse); assert.ok(!runs.some(row => row.run_id === receipt.run_id));
runs.push(receipt); writeFileSync(path, runs.map(JSON.stringify).join('\n') + '\n'); console.log(JSON.stringify(receipt));
