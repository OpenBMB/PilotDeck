import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const read = path => readFileSync(path, 'utf8').trim().split('\n');
const run = read(base + '/runs.jsonl').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-cg'); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const name = 'W5 0810 Always-On manager settles every original project stop and preserves original rejection reasons'; assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0810-ao-manager-stop-errors', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name], clauses: ['always-on/LIFE/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts'], test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  covered: 'Both original native project runtime stop paths complete cleanup then injected original logger throws. Manager allSettled visits both, AggregateError retains both exact Error identities in project order, repeated stop shares same rejection promise/no repeated cleanup, later control refuses and no Gateway effects occur.',
  remaining: 'Injected stop diagnostic failures after cleanup, not arbitrary scheduler/provider partial teardown failure; sticky failed stop intentionally exposes original errors instead of retrying possibly settled resources. No OS teardown guarantee.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => patches.set(path, [...(patches.get(path) ?? []), '@@\n-' + before + '\n+' + after.split('\n').join('\n+')]);
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = read(ledger); assert.equal(old.length, 100); update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of read(base + '/clauses.jsonl')) { const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row)); }
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
