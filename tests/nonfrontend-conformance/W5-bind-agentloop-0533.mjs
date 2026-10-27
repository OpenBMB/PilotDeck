import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 60);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0533-killed-installed-scheduler', index: 58, run: 'ao', clauses: ['sop/PERSIST/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/RUNTIME/BEHAVIOR'],
    source: ['packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py', 'packages/sop-runtime/src/staffdeck_sop_runtime/storage.py'],
    covered: 'Actual installed Python scheduler child commits original claim and effect marker then receives SIGKILL; fresh service expires original lease to result_unknown, refuses unsafe retry and wrong token, accepts only original late receipt idempotently, and cold-reads completed original request without replay.',
    remaining: 'Lease expiry clock is injected. The leaf effect marker is local; this is scheduler/storage crash proof, not full AgentLoop automatic crash recovery, power loss or business-effect exactly-once certification.' },
  { id: 'W5-0533-managed-actual-agentloop', index: 59, run: 'ar', clauses: ['sop/CALL/BEHAVIOR', 'sop/RUNTIME/BEHAVIOR', 'sop/MAN/BEHAVIOR', 'sop/PERSIST/BEHAVIOR'],
    source: ['src/cli/createLocalGateway.ts', 'src/cli/ProjectSessionFactory.ts', 'src/cli/pilotdeck-agent-loop-sidecar.ts', 'src/cli/pilotdeck-agent-loop-default-factory.ts', 'src/sop/execution/createSopNodeExecutor.ts'],
    covered: 'Actual local Gateway boots installed managed SOP; original Gateway run traverses Host/node executor and real stdio AgentLoop/default factory with injected local model. Only structured_output is exposed, one node model request completes original durable result; repeated requestId retains run, cold client reads completed, owner disposal stops service.',
    remaining: 'Local deterministic model is injected; no external model/channel/tool effect. Does not prove full durable observation completeness or AgentLoop crash recovery. ap omitted dynamic candidate entrypoints; aq mistakenly aliased source roots to test arguments, so sidecar ran as an extra hanging test. Both setup receipts remain; ar separates copied roots and test arguments.',
    first_fixture_red: 'W5-0503-local-ap', setup_retry: 'W5-0503-local-aq' },
].map(({ index, run: suffix, ...entry }) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.ok(run.passing.some(line => line.endsWith(names[index])));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [names[index]], test: spec,
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 58);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
