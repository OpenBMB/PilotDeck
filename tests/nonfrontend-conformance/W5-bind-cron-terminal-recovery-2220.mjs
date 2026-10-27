import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-cron-terminal-recovery-c';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.drift, []);
assert.equal(read(join(root, 'type-diagnostics.log')), '');
const entry = {
  id: 'W5-2220-cron-terminal-recovery',
  clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/RUNTIME/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/UNI-05/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
  source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/runtime/CronSchedule.ts'],
  test: 'tests/nonfrontend-conformance/W5-cron-terminal-recovery-2220.spec.ts',
  run_id: receipt.run_id, artifact: receipt.artifact, candidate: receipt.candidate,
  assertions: receipt.passing.map(line => line.replace(/^ok \d+ - /, '')),
  status: 'AUTHOR_EXECUTED_BOUNDED',
  covered: 'Public native Runtime startup and manual tick across two cold owners reuse exact original terminal run history. Completed once task deleted and released once; failed recurring task rescheduled to exact future noon with revision increment once; prior unknown remains unknown. Native history bytes/mtime unchanged, no new receipt or effect; second startup preserves task bytes/mtime.',
  remaining: 'Native local filesystem and injected Gateway, fixed clock; no actual crash/interruption, distributed ownership, remote provider or complete import closure. Fixture a wrong expr key and b optional-undefined expected shape retained/excluded; no product finding.',
  excluded_fixture_runs: ['W5-0503-cron-terminal-recovery-a', 'W5-0503-cron-terminal-recovery-b'],
  focused_dependency_diagnostics: 0, type_diagnostics: join(root, 'type-diagnostics.log'),
  report: 'reviews/cron-terminal-recovery-2220.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false,
};
assert.equal(entry.assertions.length, 1);
for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/cron-terminal-recovery-2220.jsonl') + '\n+' + JSON.stringify(entry) + '\n*** Update File: ' + file + '\n';
for (const original of lines) {
  const row = JSON.parse(original); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.cron_terminal_recovery_2220);
  row.cron_terminal_recovery_2220 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '@@\n-' + original + '\n+' + JSON.stringify(row) + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
