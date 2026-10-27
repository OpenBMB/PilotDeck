import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const run = read(base + '/runs.jsonl').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-ck'); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const name = 'W5 0820 public Always-On manager retries original failed startup and stop fences later project activation'; assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0820-ao-manager-start-reentry', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/CALL/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/DiscoveryScheduler.ts'], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  covered: 'Public manager first project native dormant read fails with original Error identity; later project unread. Same manager retries both original owners, exactly two fake watchers, repeated start no reads/acquisition, stop closes both. Separate stop-during-start stays pending on original read, then start rejects draining before second project activation; no watcher/Gateway effects and later start refuses.',
  remaining: 'Native state and substituted fs.watch, no actual platform watcher or arbitrary provider rollback. Does not prove full manager concurrent-start promise identity or forced deadline.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 103); update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
