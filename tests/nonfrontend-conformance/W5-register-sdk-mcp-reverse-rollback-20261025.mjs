import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-sdk-mcp-reverse-rollback-20261025/receipt.json';
const read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(receipt));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
for (const key of ['drift', 'current_drift', 'author_changed']) assert.deepEqual(run[key], []);
assert.deepEqual(run.red_green_delta, ['packages/sdk/src/client.ts']);
const report = 'reviews/w6-sdk-mcp-reverse-rollback-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_SDK_MCP_REVERSE_FAILURE_ROLLBACK', reviewed_request: 'W6-SDK-MCP-REVERSE-ROLLBACK-20261025', receipt, run,
  covered: 'Exact frozen original3 independently3/3. prepare start refusal,Query strict publication refusal,and resource client strict publication refusal each unwind newly owned actual loopback MCP endpoints second-before-first sequentially;second native close releases listener then throws,first still closes. Caller receives identical primary Error;borrowed listener never closes and still serves406. Exact red-green15-input comparison changes only client.ts:one reverse sequential helper and three replaced concurrent cleanup sites. Frozen generated JS/current inputs equal;author/red source/logs/receipts bytes+mtime unchanged.',
  remaining: '4 existing controls and author strict0 are provenance only,not rerun. No full SDK MAN registry/activation graph,normal or timeout disposal order,non-strict rollback,cleanup rejecting before native release,hostile drain,concurrent aliases or remote Gateway business effect. Generated JS frozen,not generator/source-map/type authority;borrowed node_modules unfrozen. Historical SDK01 borrowed-timeout1/1 and old selected source reviews remain their exact scope,not acceptance of this new delta or full current SDK.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 SDK MCP Reverse Failure Rollback Independent Review

${result.status}. Original3/3 independently green,exit0,15 frozen inputs drift0/current equal,red/author preserved. Receipt:${receipt}.

${result.covered}

${result.remaining}

Coordinator02:25 explicitly delegated this source delta/new3 only. No production/W6/cross-chat/external write,subagent,install or goal mutation. Original67/1096 and73 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 904); assert.equal(rows('coordination-requests.jsonl').length, 400);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-SDK-MCP-REVERSE-ROLLBACK-INDEPENDENT-20261025',
  reviewed_request: result.reviewed_request, report, receipt, status: result.status, counts: run.counts, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 SDK rollback checkpoint:delegated client.ts exact three-failure delta independently3/3,15 frozen inputs/current equal,red/author preserved;old controls not rerun.905 runs/401 queue/73 raw defects/531 clauses;original67/1096;AO31/32 authorized own state/scheduler repair next,no W6/production edit in this review;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
