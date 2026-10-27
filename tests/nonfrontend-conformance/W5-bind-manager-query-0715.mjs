import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bu'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0715-cron-manager-query', name: 'W5 0715 native Cron manager merges loaded project history and fences duplicate task mutation by original project',
    clauses: ['cron/MAN/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-06/BEHAVIOR'],
    source: ['src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/tool/CronListTool.ts'],
    covered: 'Native manager loads normalized original projects, merges loaded tasks by nextRunAt and histories by startedAt with global positive limit2; scoped limit1 isolates original project. Actual list tool overrides caller project with context.cwd. Duplicate task IDs reject unscoped update/delete/run-now/stop; explicit project delete changes only original store, zero submits/aborts. Post-stop scoped query refuses draining.',
    remaining: 'Manager remains unstarted; startup discovery has prior separate evidence. Aggregation covers only loaded projects and assumes each per-project positive-limit slice contains desired candidates; arbitrary out-of-order history/global completeness, other limits and concurrent manager startup/stop remain unproved.' },
  { id: 'W5-0715-ao-manager-project-selection', name: 'W5 0715 Always-On manager acquires only normalized enabled projects and rejects unknown controls without Gateway effects',
    clauses: ['always-on/MAN/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/CONF/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR'],
    source: ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/config/parseAlwaysOnConfig.ts'],
    covered: 'Parsed normalized enabled projects acquire native storage exactly once each; disabled project acquires none and creates no project directory. Manager publishes four unique shared tools and stable override owner. Disabled/unknown rerun/apply/abort return project_not_found; enabled missing plan returns plan_not_found, zero Gateway calls and no additional acquisition.',
    remaining: 'No manager scheduler start or admitted multi-project work in this case. Partial constructor acquisition rollback, concurrent project lifecycle and shared context tool effects retain separate obligations.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, first_fixture_red: 'W5-0503-local-bt',
    whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 86);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
