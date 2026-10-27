import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const report = 'reviews/cron-ao-followup-20261024.md';
const structured = 'reviews/cron-ao-followup-20261024.jsonl';
const read = file => readFileSync(join(base, file), 'utf8');
const append = (file, value) => writeFileSync(join(base, file), read(file).trimEnd() + '\n' + JSON.stringify(value) + '\n');
append('runs.jsonl', { run_id: 'W5-CRON-AO-FOLLOWUP-20261024-CRON', exit_code: 1, counts: { tests: 7, pass: 5, fail: 2, cancelled: 0, skipped: 0 }, artifact: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-followup-20261024/test.log', classification: 'AUTHOR_EXECUTED_BOUNDED_WITH_PRESERVED_FIXTURE_REDS', review_report: report, whole_clause_pass: false });
append('runs.jsonl', { run_id: 'W5-CRON-AO-FOLLOWUP-20261024-AO', exit_code: 0, counts: { tests: 5, pass: 5, fail: 0, cancelled: 0, skipped: 0 }, artifact: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-followup-20261024/test.log', classification: 'AUTHOR_EXECUTED_BOUNDED', review_report: report, whole_clause_pass: false });
append('coordination-requests.jsonl', { request_id: 'W5-CRON-AO-FOLLOWUP-20261024', status: 'BOUNDED_EVIDENCE_RECORDED_W4_REVIEW_PENDING', owner: 'W4 independent reviewer; W5 Cron/Always-On evidence owner', report, structured, request: 'Review focused Cron persistence/migration refusal and Always-On migration/plan persistence/residual-lock assertions; preserve two Cron 2050 fixture reds; no whole-clause acceptance.', cross_chat_message_sent: false, whole_clause_pass: false });
for (const file of ['status.md', 'handoff.md']) {
  const path = join(base, file), text = read(file), heading = text.split('\n')[0];
  const line = file === 'status.md'
    ? '2026-10-24 focused Cron/Always-On follow-up: Cron persistence and 4420 migration refusal passed 5/5 named assertions; 2050 legacy-session fixture reds remain preserved (7 tests, 5 pass/2 fail). Always-On 2120/4040/3700 passed 5/5. No source edit or focused type rerun; whole clauses remain false. See reviews/cron-ao-followup-20261024.md.'
    : '2026-10-24 Cron/Always-On focused follow-up: Cron persistence and 4420 migration refusal passed 5/5 while 2050 legacy-session fixture reds remain preserved; Always-On 2120/4040/3700 passed 5/5. Exact artifacts and limits are in reviews/cron-ao-followup-20261024.md; no whole-clause acceptance or red overwrite.';
  writeFileSync(path, text.startsWith(line) ? text : heading + '\n\n' + line + '\n' + text.slice(heading.length + 1));
}
console.log(JSON.stringify({ report, runs: 2, queue: 1, goal: 'ACTIVE' }));
