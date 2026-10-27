import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0533-cron-actual-gateway-loop', suffix: 'ay', name: 'W5 0533 actual local Gateway Cron scheduler runs real stdio AgentLoop and persists original child run once',
    clauses: ['cron/MAN/BEHAVIOR', 'cron/RUNTIME/BEHAVIOR', 'cron/UNI-04/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
    source: ['src/cli/pilotdeck.ts', 'src/cli/ProjectAutomationBundle.ts', 'src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronFire.ts', 'src/cli/createLocalGateway.ts'],
    covered: 'Production entry composition ProjectAutomationBundle initial Gateway options, attach actual Gateway and start native manager/scheduler; registered project original scheduled task run-now creates independent child, one local model request through real stdio AgentLoop completes one history run; cold composition retains original schedule/runId and does not replay.',
    remaining: 'Deterministic local model only, no external result delivery/channel. aw omitted formal automation owner; ax omitted project registration and correctly failed PROJECT_NOT_FOUND before model. Original fixtures retained. No power-loss or remote transport proof.',
    first_fixture_red: 'W5-0503-local-aw', additional_fixture_red: 'W5-0503-local-ax' },
  { id: 'W5-0533-ao-actual-gateway-loop', suffix: 'az', name: 'W5 0533 actual automation Gateway Always-On rerun crosses real AgentLoop tool callback and original report store',
    clauses: ['always-on/MAN/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR', 'always-on/EXT/BEHAVIOR'],
    source: ['src/cli/ProjectAutomationBundle.ts', 'src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts', 'src/cli/createLocalGateway.ts'],
    covered: 'Actual automation bundle and Gateway with native manager/store, seeded original local cycle/workspace/plan; real stdio AgentLoop execution/report and actual always_on_report host callback persist original report, completed plan and one parent history with original cycle linkage. Exact execution/report overrides and lock released, original project unchanged and queries do not invoke model.',
    remaining: 'Rerun reuses seeded local workspace; discovery/workspace creation have separate four-phase snapshot proof. Model is local deterministic; no external model/business patch, native worktree or full durable observation completeness.' },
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
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 63);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
