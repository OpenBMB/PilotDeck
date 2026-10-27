import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation'; const spec = 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts';
const names = [...readFileSync(spec, 'utf8').matchAll(/^test\('([^']+)'/gm)].map(match => match[1]);
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const definitions = [
  ['skills-native-import', 41, 'w', 'Actual copy and symlink imports, project-only write, new manager read/list/scan without mtime mutation or helper execution, deletion preserves symlink source.', 'Fixture v searched slug despite name/description-only query; original failure retained, corrected query w passes.'],
  ['skills-migration-dry-run', 42, 'v', 'Custom-source migration dry-run creates no pilot home; execute preserves exact source/destination, repeated cold attempt reports conflict with no mtime mutation.', 'Copy/default-conflict path only; overwrite/rename, abrupt interruption and every platform remain separate.'],
];
const entries = definitions.map(([id, index, suffix, covered, remaining]) => {
  const run = runs.find(row => row.run_id === 'W5-0503-local-' + suffix); assert.ok(run.passing.some(value => value.endsWith(names[index])));
  return { id: 'W5-0533-' + id, status: 'AUTHOR_EXECUTED_BOUNDED', clauses: ['skills/CALL/BEHAVIOR', 'skills/PERSIST/BEHAVIOR'],
    assertions: [names[index]], test: spec, source: ['src/extension/skills/SkillManager.ts', 'src/extension/skills/migrateSkills.ts'],
    run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, covered, remaining, whole_clause_pass: false, independent_review: 'W4 pending' };
});
const patches = new Map(); const update = (path, before, after) => {
  const header = '*** Update File: ' + cwd + '/' + path; const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+');
  patches.set(header, patches.has(header) ? patches.get(header) + '\n' + hunk : header + '\n' + hunk);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const lines = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(lines.length, 41);
update(ledger, lines.at(-1), [lines.at(-1), ...entries.map(JSON.stringify)].join('\n'));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const selected = entries.filter(entry => entry.clauses.includes(row.subrequirement_id)); if (!selected.length) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [], original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(...selected); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches.values()].join('\n') + '\n*** End Patch');
