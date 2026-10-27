import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-sdk-timeout-drain-20261025/receipt.json';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(receipt));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
for (const key of ['drift', 'current_drift', 'author_changed']) assert.deepEqual(run[key], []);
assert.deepEqual(run.red_green_delta, ['packages/sdk/src/client.ts']);
const report = 'reviews/w6-sdk-timeout-drain-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_SDK_TIMEOUT_CLEANUP_JOIN', reviewed_request: 'W6-SDK-TIMEOUT-DRAIN-20261025', receipt, run,
  covered: 'Exact frozen original2 independently2/2. Actual MCP and hook listeners have native close held across initialization timeout. Timeout returns before release;subsequent asyncDispose stays pending and joins saved cleanup. MCP second close fully ends before first begins. Hook timeout cleanup and resumed-start both call idempotent close,with duplicate calls explicitly retained;listener unreachable after disposal. Borrowed listener stays406,submits0,result_unknown. Exact red-green15-input comparison changes only client.ts:initializationCleanup promise,timeout reverse cleanup,and close joins it. Current inputs equal;author/red source/logs/receipts bytes+mtime unchanged.',
  remaining: '32 author controls and strict0 are provenance only,not rerun. Two controlled local schedules only;no arbitrary hostile close,cleanup rejection before release,OS crash,remote effect or full SDK lifecycle/MAN acceptance. Ordinary multi-endpoint disposal remains concurrent;hook duplication is not a close-once promise. No Gateway Session compensation. Generated JS frozen,not generator/source/type authority;borrowed node_modules unfrozen. Earlier frozen initialization failure review remains valid only for that exact delta,not whole current client.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 SDK Timeout Cleanup Join Independent Review

${result.status}. Original2/2 independently green,exit0,15 frozen inputs drift0/current equal,red/author preserved. Receipt:${receipt}.

${result.covered}

${result.remaining}

Continuing authorized bounded W6 review;frozen sdk-timeout-drain report names this source delta/new2. No production/W6/cross-chat/external write,subagent,install or goal mutation. Original67/1096 and73 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 911); assert.equal(rows('coordination-requests.jsonl').length, 404);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-SDK-TIMEOUT-DRAIN-INDEPENDENT-20261025',
  reviewed_request: result.reviewed_request, report, receipt, status: result.status, counts: run.counts, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK timeout checkpoint:frozen native MCP/hook cleanup join independently2/2,15 inputs/current equal,red/author preserved;32 controls provenance only. Earlier initialization failure independent3/3 remains frozen-delta only. AO31/32 author12/12 plus lock-stage controls-b6/6,AUTHOR_FIXED_PENDING_W4.912 runs/405 queue/73 defects/531 clauses;original67/1096;no W6/production edit in review;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));

