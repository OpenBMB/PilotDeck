import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-br'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0705-cron-cold-history-query', name: 'W5 0705 native Cron cold history query skips malformed rows and limits by append order without dispatch',
    clauses: ['cron/CALL/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-06/BEHAVIOR'],
    source: ['src/cron/runtime/CronRuntime.ts', 'src/cron/storage/CronTaskStore.ts'],
    covered: 'Native cold store and public runtime listTasks includeHistory/limit return original last2 by reverse append order despite out-of-order timestamps. Malformed JSON and future-schema incomplete rows skipped, original result_unknown error retained; default public list omits history. Empty store returns empty; Gateway calls zero; original history bytes/mtime unchanged.',
    remaining: 'Positive finite limits2/50 only; zero/negative/noninteger limits, retention, arbitrary valid-JSON shape/outcome validation, manager multi-project ordering and durable observation completeness unproved.' },
  { id: 'W5-0705-ao-cold-event-query', name: 'W5 0705 Always-On cold event query sorts timestamps filters inclusive boundary and preserves malformed source',
    clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR'],
    source: ['src/always-on/storage/AlwaysOnEventStore.ts'],
    covered: 'Native cold event store returns empty when absent, sorts out-of-append-order timestamps descending and retains original event/run/project identities. since is inclusive; positive limit applied after filtering, later-than-last yields empty and invalid date omits filtering. Malformed JSON/blank lines skipped without changing original bytes/mtime.',
    remaining: 'Only well-shaped decoded events plus invalid JSON tested. No event schema/version admission guarantee, arbitrary valid-JSON shape, zero/noninteger limit, retention/cursor/auth or producer flush/durable domain projection completeness proof.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 82);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
