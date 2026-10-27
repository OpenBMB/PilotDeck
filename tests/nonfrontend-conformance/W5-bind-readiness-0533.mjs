import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]); assert.equal(names.length, 50);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const entries = [
  { id: 'W5-0533-host-readiness-stop', index: 47, suffix: 'ae', clauses: ['sop/MAN/BEHAVIOR', 'sop/LIFE/BEHAVIOR'],
    source: ['src/sop/execution/SopExecutionHost.ts'],
    covered: 'Both preflight and health pending boundaries retain original startup/disposal promises; stop waits original request, rejects restart, then no claim or effect occurs.',
    remaining: 'Deterministic injected client requests, not full Gateway boot or network abort; hung borrowed request has no separate timeout guarantee here.' },
  { id: 'W5-0533-host-readiness-failure-manifest', index: 48, suffix: 'ae', clauses: ['sop/MAN/BEHAVIOR', 'sop/LIFE/BEHAVIOR'],
    source: ['src/sop/execution/SopExecutionHost.ts', 'src/agent/runtime/DomainModuleAssembly.ts'],
    covered: 'Missing request dependency refused at construction; preflight/health errors retain exact original error, no claim/effect, dispose drains; Host manifest implementation, operation scope, structural version, methods and original borrowed-owner identity asserted.',
    remaining: 'Host structural manifest only, not wire protocol manifest or complete Gateway assembly graph.' },
  { id: 'W5-0533-sop-config-consumer', index: 49, suffix: 'af', clauses: ['sop/CONF/BEHAVIOR'],
    source: ['src/pilot/config/parseModulesConfig.ts'],
    covered: 'Actual module config parser selects portable-sop/v4, original resolved data path, credential variable, health/approval/concurrency/startup defaults, independent v3 path; rejects ten incompatible fields/profiles and disabled/env conflict without file writes.',
    remaining: 'Parser-level configuration consumer. Full YAML loader, Gateway credential/environment selection, runtime refresh and arbitrary deployment profiles remain separate.' },
].map(({ index, suffix, ...entry }) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
  assert.ok(run.passing.some(line => line.endsWith(names[index])));
  return { ...entry, status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [names[index]], test: spec, run_id: run.run_id,
    artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 47);
update(ledger, old.at(-1), old.at(-1) + '\n' + entries.map(JSON.stringify).join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const matches = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!matches.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...matches); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
