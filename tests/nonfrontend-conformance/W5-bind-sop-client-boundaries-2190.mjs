import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-sop-client-boundaries-a';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.drift, []);
assert.equal(read(join(root, 'type-diagnostics.log')), '');
const entry = {
  id: 'W5-2190-sop-client-boundaries',
  clauses: ['sop/CALL/BEHAVIOR', 'sop/TYPES/BEHAVIOR', 'sop/WAIT/BEHAVIOR', 'sop/ENTITY/BEHAVIOR', 'sop/RUNTIME/BEHAVIOR', 'sop/EXT/BEHAVIOR', 'sop/UNI-05/BEHAVIOR'],
  source: ['src/sop/execution/SopExecutionClient.ts'],
  test: 'tests/nonfrontend-conformance/W5-sop-client-boundaries-2190.spec.ts',
  run_id: receipt.run_id, artifact: receipt.artifact, candidate: receipt.candidate,
  assertions: receipt.passing.map(line => line.replace(/^ok \d+ - /, '')),
  status: 'AUTHOR_EXECUTED_BOUNDED',
  covered: 'Native Client rejects invalid pagination/timeout/runId before requests; exact default/explicit query and cancel/retry/resume routes, scope/body/signal. Real preflight order reaches async binding with original definitions/model; run creation waits successful binding. Wait returns original terminal or zero-budget running result and original abort reason after native delay without another poll.',
  remaining: 'Request transport injected; no HTTP wire, SQLite business rules, provider, Python service, all wait deadlines or complete import closure. Unknown-field/async validation refusal already reused in1690, not recounted. Historical reds preserved.',
  focused_dependency_diagnostics: 0, type_diagnostics: join(root, 'type-diagnostics.log'),
  report: 'reviews/sop-client-boundaries-2190.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false,
};
assert.equal(entry.assertions.length, 3);
for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
const report = join(base, 'reviews/sop-client-boundaries-2190.jsonl');
if (existsSync(report)) assert.deepEqual(JSON.parse(read(report)), entry);
let patch = '*** Begin Patch\n' + (existsSync(report) ? '' : '*** Add File: ' + report + '\n+' + JSON.stringify(entry) + '\n') + '*** Update File: ' + file + '\n';
for (const id of [...entry.clauses].sort((a, b) => lines.findIndex(line => JSON.parse(line).subrequirement_id === a) - lines.findIndex(line => JSON.parse(line).subrequirement_id === b))) {
  const original = lines.find(line => JSON.parse(line).subrequirement_id === id); assert.ok(original, id);
  const row = JSON.parse(original); assert.ok(!row.sop_client_boundaries_2190);
  row.sop_client_boundaries_2190 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '@@\n-' + original + '\n+' + JSON.stringify(row) + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
