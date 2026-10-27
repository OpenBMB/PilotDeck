import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const report = 'reviews/enum-followup-20261024.md';
const read = f => readFileSync(join(base, f), 'utf8');
const append = (f, row) => writeFileSync(join(base, f), read(f).trimEnd() + '\n' + JSON.stringify(row) + '\n');
append('runs.jsonl', { run_id: 'W5-ENUM-FOLLOWUP-20261024-AO', exit_code: 0, counts: { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 }, artifact: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/enum-followup-20261024/ao.log', classification: 'AUTHOR_EXECUTED_BOUNDED_CURRENT_ENUM_EVIDENCE', review_report: report, whole_clause_pass: false });
append('runs.jsonl', { run_id: 'W5-ENUM-FOLLOWUP-20261024-CRON', exit_code: 0, counts: { tests: 14, pass: 14, fail: 0, cancelled: 0, skipped: 0 }, artifact: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/enum-followup-20261024/cron.log', classification: 'AUTHOR_EXECUTED_BOUNDED_CURRENT_SCHEDULE_MIGRATION', review_report: report, whole_clause_pass: false });
append('coordination-requests.jsonl', { request_id: 'W5-ENUM-FOLLOWUP-20261024', status: 'BOUNDED_EVIDENCE_RECORDED_W4_REVIEW_PENDING', owner: 'W4 independent reviewer; W5 Cron/Always-On evidence owner', report, request: 'Review current green named enum and Cron schedule-migration assertions; historical AO enum reds are superseded only for this exact bounded behavior. Preserve all other reds and no whole-clause acceptance.', cross_chat_message_sent: false, whole_clause_pass: false });
for (const file of ['status.md', 'handoff.md']) {
  const text = read(file), heading = text.split('\n')[0];
  const line = file === 'status.md'
    ? '2026-10-24 enum follow-up: current Always-On unknown plan/cycle status refusals pass 2/2 with no Gateway effect or source rewrite; Cron schedule-migration suite passes 14/14. Historical AO enum reds are retained as provenance; no production edit or whole-clause acceptance. See reviews/enum-followup-20261024.md.'
    : '2026-10-24 enum follow-up: current Always-On unknown plan/cycle status refusals pass 2/2 and Cron schedule migration passes 14/14. Historical reds and frozen candidates remain preserved; exact limits are in reviews/enum-followup-20261024.md.';
  writeFileSync(join(base, file), heading + '\n\n' + line + '\n' + text.slice(heading.length + 1));
}
console.log(JSON.stringify({ report, runs: 2, queue: 1, goal: 'ACTIVE' }));
