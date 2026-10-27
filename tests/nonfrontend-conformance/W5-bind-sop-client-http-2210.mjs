import assert from 'node:assert/strict';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-sop-client-http-a';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(receipt.exit_code, 0); assert.deepEqual(receipt.drift, []);
assert.equal(read(join(root, 'type-diagnostics.log')), '');
const entry = {
  id: 'W5-2210-sop-client-http',
  clauses: ['sop/CALL/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/TYPES/BEHAVIOR', 'sop/ENTITY/BEHAVIOR', 'sop/WAIT/BEHAVIOR', 'sop/UNI-05/BEHAVIOR'],
  source: ['src/sop/execution/SopExecutionClient.ts'],
  test: 'tests/nonfrontend-conformance/W5-sop-client-http-2210.spec.ts',
  run_id: receipt.run_id, artifact: receipt.artifact, candidate: receipt.candidate,
  assertions: receipt.passing.map(line => line.replace(/^ok \d+ - /, '')),
  status: 'AUTHOR_EXECUTED_BOUNDED',
  covered: 'Native Client/fetch against W5-owned loopback HTTP: exact GET/POST authorization/scope/content type/body; explicit409 preserves code/message/details,503 fallback; malformed query/preflight JSON stays SyntaxError, malformed retry receipt becomes unsafe unknown with exact recovery identity. Held native body caller abort retains original Error cause; native timeout retains TimeoutError cause and original run request identity. No retries or extra request.',
  remaining: 'Controlled loopback HTTP only; no Python/SQLite business rules, real provider, remote network/platform, every transport condition or complete import closure. Servers and owned connections close in finally; historical reds preserved.',
  focused_dependency_diagnostics: 0, type_diagnostics: join(root, 'type-diagnostics.log'),
  report: 'reviews/sop-client-http-2210.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false,
};
assert.equal(entry.assertions.length, 2);
for (const file of [...entry.source, entry.test]) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/sop-client-http-2210.jsonl') + '\n+' + JSON.stringify(entry) + '\n*** Update File: ' + file + '\n';
for (const original of lines) {
  const row = JSON.parse(original); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.sop_client_http_2210);
  row.sop_client_http_2210 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '@@\n-' + original + '\n+' + JSON.stringify(row) + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
