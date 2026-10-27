import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-sdk-original-timeout-successor-20261025/receipt.json';
const run = json(receipt);
assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.source_files, 28); assert.ok(run.preparations.every(item => item.exit_code === 0));
assert.equal(rows('runs.jsonl').length, 933); assert.equal(rows('coordination-requests.jsonl').length, 422);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/w6-sdk-original-timeout-successor-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_CURRENT_SDK_ORIGINAL_TIMEOUT_SUCCESSOR', receipt, run,
  covered: 'Three unchanged original SDK01 timeout assertions independently3/3 against private copy of28 frozen current-equal selected inputs. Existing protocol generator and SDK strict tsc independently exit0 inside W5 candidate before test. Actual100ms timer triggers timeout. Borrowed original native MCP listener remains406 with close0;owned acquired and late-start endpoints close exactly1,refuse subsequent HTTP,submit0. Current client includes later initialization-close-reentry repair. Author28 inputs,manifest,receipt and3 logs bytes+mtime unchanged.',
  remaining: run.boundary + ' This is current successor bounded verification,not a fresh red-green isolated repair or original-red rerun. Selected original fixtures are byte-identical copies;43 other author lifecycle controls not rerun. Prior historical red and independent opinions retained. Current language/Cron groups remain W5-only. No W6 or production edit,subagent,cross-chat send,install or external provider effect.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 SDK Original Timeout Successor Independent Review\n\n${result.covered}\n\n${result.remaining}\n\nReceipt:${receipt}.\n\n934 runs/423 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: run.run_id, report, receipt, status: result.status, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK original-timeout successor independent3/3,current28 inputs equal,private generation/build0,borrowed406/close0,owned+late close1/refuse HTTP/submits0;author inputs/logs/receipt preserved.934 runs/423 queue/73 defects/531 clauses;AO language2/2,Cron unknown/marker2 distinct retained;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
