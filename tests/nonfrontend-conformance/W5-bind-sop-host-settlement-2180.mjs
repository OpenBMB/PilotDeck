import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-sop-host-settlement-a';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.drift, []);
assert.equal(read(join(root, 'type-diagnostics.log')), '');
const entry = {
  id: 'W5-2180-sop-host-settlement',
  clauses: ['sop/CALL/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/ENTITY/BEHAVIOR', 'sop/RUNTIME/BEHAVIOR', 'sop/EXT/BEHAVIOR', 'sop/UNI-05/BEHAVIOR', 'sop/UNI-07/BEHAVIOR'],
  source: ['src/sop/execution/SopExecutionHost.ts', 'src/sop/execution/SopExecutionClient.ts'],
  test: 'tests/nonfrontend-conformance/W5-sop-host-settlement-2180.spec.ts',
  run_id: receipt.run_id, artifact: receipt.artifact, candidate: receipt.candidate,
  assertions: receipt.passing.map(line => line.replace(/^ok \d+ - /, '')),
  status: 'AUTHOR_EXECUTED_BOUNDED',
  covered: 'Public native Host start/dispose with injected client: invalid result submits exact unknown fallback with original lease/model/usage, stale lease reports original error without retry, generic refusal retries same original body three times without leaf replay. Native timer enters held heartbeat; shared disposal aborts leaf and awaits heartbeat before exact unknown receipt and final settlement; restart refuses.',
  remaining: 'Injected transport/leaf only. No SQLite receipt persistence, actual network, Python Runtime, provider, cross-process recovery, all heartbeat variants or current whole dependency closure. Existing historical reds remain preserved.',
  focused_dependency_diagnostics: 0, type_diagnostics: join(root, 'type-diagnostics.log'),
  report: 'reviews/sop-host-settlement-2180.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false,
};
assert.equal(entry.assertions.length, 2);
for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/sop-host-settlement-2180.jsonl') + '\n+' + JSON.stringify(entry) + '\n*** Update File: ' + file + '\n';
for (const id of entry.clauses) {
  const original = lines.find(line => JSON.parse(line).subrequirement_id === id); assert.ok(original, id);
  const row = JSON.parse(original); assert.ok(!row.sop_host_settlement_2180);
  row.sop_host_settlement_2180 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '@@\n-' + original + '\n+' + JSON.stringify(row) + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
