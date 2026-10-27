import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0650-cron-config-consumer', suffix: 'bi', name: 'W5 0650 parsed cron concurrency and timezone reach native defer and original admitted run',
    clauses: ['cron/CONF/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'],
    source: ['src/cron/config/parseCronConfig.ts', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronScheduler.ts'],
    covered: 'Actual parser values reach native runtime/scheduler: maxConcurrentRuns2 with active2 defers original due task one minute and revision1 without submit; active1 at deferred time admits one original task/run. Asia/Shanghai persists; one original history after drain.',
    remaining: 'Injected shared active count/Gateway and manual ticks; runTimeoutMinutes3 is parsed but timeout duration is not asserted. bi aggregate exit1 belongs only other fixture.' },
  { id: 'W5-0650-ao-config-consumer', suffix: 'bj', name: 'W5 0650 parsed Always-On recent lease stale cutoff and cooldown reach real scheduler gates',
    clauses: ['always-on/CONF/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
    source: ['src/always-on/config/parseAlwaysOnConfig.ts', 'src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/runtime/DiscoveryGates.ts', 'src/always-on/runtime/ChannelLeaseRegistry.ts'],
    covered: 'Actual parsed recent2minutes/stale30seconds/cooldown3minutes reach native scheduler. Fresh recent lease blocks, injected clock+31seconds expires it and fires once; persisted completion time blocks cooldown, exact3minute boundary admits second fire and releases lock.',
    remaining: 'Injected clock/fire and manually seeded lastFireCompletedAt distinguish gate proof from real phase completion. No native timer or real channel adapter lease proof.',
    first_fixture_red: 'W5-0503-local-bi' },
].map(({ suffix, name, ...entry }) => {
  const run = runs.find(value => value.run_id === 'W5-0503-local-' + suffix); assert.ok(run.passing.some(line => line.endsWith(name)));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 70);
update(ledger, old.at(-1), [old.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
