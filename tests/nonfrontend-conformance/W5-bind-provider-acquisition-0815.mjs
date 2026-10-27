import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const run = read(base + '/runs.jsonl').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-cj'); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const entries = [
  { id: 'W5-0815-cron-provider-acquisition', assertions: ['W5 0815 Cron failed provider acquisition preserves original error and same manager retries without leaked dispatch'],
    clauses: ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'], source: ['src/cron/runtime/CronManager.ts', 'src/cron/runtime/CronRuntime.ts'],
    covered: 'First provider create throws original Error identity before runtime publication/project recording. Same manager retries successfully, records once and reuses original instance on next query; no Gateway submit/abort/close, store writes or borrowed dispose call.',
    remaining: 'Synchronous create refusal before provider resource returned only; no arbitrary partial provider resource rollback, failed recordProjectKey or startup recovery claim.' },
  { id: 'W5-0815-ao-provider-acquisition', assertions: ['W5 0815 Always-On constructor acquisition refusal preserves original provider error and stops later project acquisition'],
    clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'], source: ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnProjectStorageProvider.ts'],
    covered: 'Three enabled projects, native storage create for first and original Error on second. Constructor stops before third, preserves Error identity and creates no project directory. New manager with refusal removed acquires all three; unstarted stop invokes no Gateway effects or invented provider dispose.',
    remaining: 'Native storage constructors own paths/store objects without open handles. No arbitrary allocating provider rollback/dispose API or same failed constructor-instance retry claim.' },
].map(entry => ({ ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' }));
for (const entry of entries) for (const name of entry.assertions) assert.ok(run.passing.some(line => line.endsWith(name)));
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 101); update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].filter(([path]) => process.argv[2] === 'clauses' ? path.endsWith('/clauses.jsonl') : !path.endsWith('/clauses.jsonl')).map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
