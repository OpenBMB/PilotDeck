import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const path = join(base, 'clauses.jsonl'), lines = readFileSync(path, 'utf8').trimEnd().split('\n');
const rows = lines.map(JSON.parse), before = rows.map(row => ({ id: row.subrequirement_id,
  requirement: row.requirement, remaining: row.remaining, whole_clause_pass: row.whole_clause_pass }));
const groups = [
  { key: 'ao_query_schema_20261025', report: 'reviews/ao-query-schema-20261025.md',
    ids: ['always-on/PERSIST/BEHAVIOR', 'always-on/ENTITY/BOUNDARY', 'always-on/TYPES/BOUNDARY',
      'always-on/PROJECTION/BOUNDARY', 'always-on/CALL/BOUNDARY', 'always-on/UNI-06/BEHAVIOR'],
    scope: '2/2 native/public reader schema-status characterization;cycle refusal and empty-plan short circuit;compatibility owner decision remains open.' },
  { key: 'ao_query_session_projection_20261025', report: 'reviews/ao-query-session-projection-20261025.md',
    ids: ['always-on/CALL/BEHAVIOR', 'always-on/ENTITY/BEHAVIOR', 'always-on/PROJECTION/BEHAVIOR', 'always-on/UNI-06/BEHAVIOR'],
    scope: '2/2 controlled session Error/undefined fallback,explicit retry and activity/archive precedence with native bytes unchanged;no durable source or completeness acceptance.' },
  { key: 'native_manifest_current_20261025', report: 'reviews/native-manifest-current-20261025.md',
    ids: ['cron/MAN/INVENTORY', 'always-on/MAN/INVENTORY', 'cron/CALL/BOUNDARY', 'always-on/CALL/BOUNDARY'],
    scope: 'Current native4-class18 control method links/0 omissions,scope/freeze/borrowed owner1/1;old6-gap capture and authorized3490 repair retained;not independent self-review/full assembly acceptance.' },
  { key: 'cron_query_stop_20261025', report: 'reviews/cron-query-stop-20261025.md',
    ids: ['cron/CALL/BOUNDARY', 'cron/LIFE/BOUNDARY', 'cron/UNI-06/BEHAVIOR', 'cron/UNI-07/BOUNDARY'],
    scope: '3/3 held query outlives stop;late runtime/scoped/global reads differ;owner semantics open,not mandatory cancellation/drain contract.' },
  { key: 'cron_writer_requirement_20261025', report: 'reviews/cron-writer-current-requirement-20261025.md',
    ids: ['cron/PERSIST/BOUNDARY', 'cron/ENTITY/BOUNDARY', 'cron/LIFE/BOUNDARY', 'cron/UNI-03/BOUNDARY'],
    scope: 'User multiwriter/expectedRevision requirement resolved;R57/R58/R59 exact bounded independent evidence reused;7 selected files+4 runtime methods equal,whole runtime differs;no cross-host/powerloss/full-current acceptance.' },
];
let bindings = 0;
for (const group of groups) {
  assert.ok(readFileSync(join(base, group.report), 'utf8').length > 0);
  for (const id of group.ids) {
    const row = rows.find(row => row.subrequirement_id === id); assert.ok(row, id);
    assert.equal(Object.hasOwn(row, group.key), false);
    row[group.key] = { report: group.report, scope: group.scope, original_remaining_preserved: true, whole_clause_pass: false };
    bindings++;
  }
}
assert.equal(bindings, 22);
assert.deepEqual(rows.map(row => ({ id: row.subrequirement_id, requirement: row.requirement,
  remaining: row.remaining, whole_clause_pass: row.whole_clause_pass })), before);
let patch = '*** Begin Patch\n*** Update File: ' + path + '\n';
rows.forEach((row, index) => {
  const next = JSON.stringify(row);
  if (next !== lines[index]) patch += '@@\n-' + lines[index] + '\n+' + next + '\n';
});
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ rows: rows.length, bindings, unique_rows_updated: rows.filter(row => groups.some(group => Object.hasOwn(row, group.key))).length,
  original_requirements_remaining_preserved: true, behavior_reruns: 0, whole_clause_pass: false }));
