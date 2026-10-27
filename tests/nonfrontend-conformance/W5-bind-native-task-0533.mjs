import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0533-native-world-task', suffix: 'au', name: 'W5 0533 native execution world task completes real child and cold project snapshot without replay',
    clauses: ['task/MAN/BEHAVIOR', 'task/CONF/BEHAVIOR', 'task/PERSIST/BEHAVIOR', 'task/UNI-04/BEHAVIOR'],
    source: ['src/tool/execution-world/ExecutionWorldBundle.ts', 'src/task/runtime/BackgroundTaskRuntime.ts', 'src/task/storage/BackgroundTaskSnapshotStore.ts'],
    covered: 'Actual native project execution-world factory with danger-full-access runs one local Node stdout child; public wait completes, one live callback, original session/agent, output and filters. Shared owner disposal is idempotent and fences queries/admission. Cold factory restores original project state/output and queries without changing bytes or live completion replay.',
    remaining: 'darwin native unrestricted local child only; sandbox/Linux/Windows and full Gateway task-consumer assembly remain separate. at preliminary green used concrete waitFor; au replaces it with public Port wait and is authoritative.' },
  { id: 'W5-0533-native-task-tools', suffix: 'av', name: 'W5 0533 native task tools fence original session and cancellation wait never stops borrowed child',
    clauses: ['task/CALL/BEHAVIOR', 'task/ENTITY/BEHAVIOR', 'task/TYPES/BEHAVIOR', 'task/AGENT/BEHAVIOR', 'task/RUNTIME/BEHAVIOR'],
    source: ['src/tool/builtin/taskTools.ts', 'src/task/runtime/BackgroundTaskRuntime.ts'],
    covered: 'Actual task_create/list/output/wait/stop tools over native runtime; original session scope and incremental output, foreign list empty and foreign output/wait/stop invalid input without signal, abort maps tool_aborted without stopping child, original stop emits one SIGTERM and repeated stop no-ops, final output/wait and unsupported provider mapping.',
    remaining: 'Detached-shell handle injected; no external command or real signal in this case. Native real-child factory proof is separate au. Does not establish full Gateway consumer or shared durable observation completeness.' },
].map(({ suffix, name, ...entry }) => {
  assert.ok(readFileSync(spec, 'utf8').includes(name)); const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix);
  assert.equal(run.exit_code, 0); assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: spec, run_id: run.run_id,
    artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 61);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
