import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bq'); assert.equal(run.exit_code, 0);
const entries = [
  { id: 'W5-0705-ao-language-project-consumer', name: 'W5 0705 parsed Always-On language reaches original discovery request and normalized disabled project blocks admission',
    clauses: ['always-on/CONF/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/CALL/BEHAVIOR'],
    covered: 'Parsed en/zh-CN changes actual original discovery Gateway request first-line language, with exact parent/child/project/context. Both variants persist one original no-plan history and release contexts. Parser normalizes project/child/.. to original project; disabled normalized project refuses scheduler dispatch before lock.',
    remaining: 'Injected Gateway terminal and empty catalog; execution/report/apply prompt language, external model interpretation and all alternate project profiles remain unproved.' },
  { id: 'W5-0705-ao-daily-budget-rollover', name: 'W5 0705 parsed Always-On daily budget survives cold scheduler and resets only at UTC day boundary',
    clauses: ['always-on/CONF/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR'],
    covered: 'Parsed budget1/cooldown0 admits one real scheduler tick with native started-state write, rejects same-day repeat and reconstructed scheduler at UTC midnight-minus1ms without touching state bytes. Exact next UTC day admits one new run, cold count1/day/original lastRunId and released lock; next tick blocks.',
    remaining: 'Clock and fire callback injected; no real24hour wait, cross-process budget transaction, local timezone alternative or full Fire completion in this case. Scheduler timer cadence and preferred lease selection remain separate.' },
].map(({ name, ...entry }) => {
  assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    source: ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/storage/DiscoveryStateStore.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 80);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
