import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3650-acp-load-720-a';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
assert.equal(existing.length, 637); assert.ok(!existing.some(x => x.run_id === r.run_id));
assert.equal(r.exit_code, 0); assert.deepEqual(r.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
assert.equal(c.files.length, 725);
for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(c.source, f))), f);
for (const p of r.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
assert.ok(read(r.artifact).split('\n').includes(r.passing[0]));
const w6 = join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation');
const runs = read(join(w6, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
const old = runs.find(x => x.id === 'protocol11'); assert.equal(old.exit, 1); assert.ok(existsSync(old.log));
const originalFixture = join(root, 'tests/cli/D-feature-acp-load-resources.spec.ts');
const oldLoad = runs.find(x => x.id === 'assembly-current656');
assert.ok(oldLoad); assert.ok(readFileSync(originalFixture).equals(readFileSync(join(oldLoad.cwd, 'tests/cli/D-feature-acp-load-resources.spec.ts'))));
const currentDrift = c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
r.receipt = receipt; r.review_report = 'reviews/w6-acp-load-3660.md'; r.independent_disposition = 'ACCEPTED_BOUNDED_W6_ACP_HOST_LOAD_SUPPLEMENT';
replace(receipt, before, JSON.stringify(r, null, 2)); append(join(base, 'runs.jsonl'), [{ ...r, captured_files: c.files.length, current_drift: currentDrift }]);
const entry = { id: 'W5-3660-W6-ACP-LOAD', responds_to: 'W6-ACP-LOAD-REVIEW-721;Coordinator20:46', evidence: r,
  captured_files: c.files.length, current_drift: currentDrift, original_fixture_byte_equal_656: true,
  original_protocol11: { exit_code: old.exit, log: old.log, mtime_ms: statSync(old.log).mtimeMs },
  new_repair_groups: 0, bounded_w6_groups: 61, selected_w5_green_names: 339, whole_clause_pass: false };
add(join(base, 'reviews/w6-acp-load-3660.jsonl'), JSON.stringify(entry));
add(join(base, r.review_report), `# W5 Independent ACP Host Load3660

Exact frozen720 independently1/1 exit0,fail/cancel/skip0,source drift0. All725 captured files equal the author snapshot; current worktree drift is explicitly recorded in JSONL. Author receipt/log/manifest bytes and mtimes preserved. Original host fixture is byte-equal assembly-current656; protocol11 whole exit1 remains untouched. Existing ACP evidence supplement only,no new repair-group or W5 selected-name increment.638 unique W5 runs/531 clauses/155 coordination rows;339 W5 names/61 W6 groups/provider10.

Actual createLocalGateway and original registry/session composition use controlled MCP and AgentLoop. Held old MCP stop prevents replacement allocation. Release permits exact namespaced new server/command; old rules object is replaced,session grants cleared,permission mode reset and one lease retained. Failed discovery preserves ACP outer error/MCP cause,stops old and candidate once and leaves zero leases/grants. Explicit recovery restores one lease without grants; final dispose stops every runtime once. AgentLoop.run/MCP.callTool fail if invoked,so business execution is not replayed.

Bounded host load evidence only: no actual ACP adapter/stdio/editor,physical MCP process,failed physical stop,full permission enforcement or whole current dependency closure is certified. The raw intentional discovery/empty-store/SQLite diagnostics remain. This addresses720's independent-review request without inheriting old656 current-closure acceptance. Native provider3490/W4 R46 remains separately bounded. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, source_request: entry.responds_to, status: r.independent_disposition, report: r.review_report, receipt,
  new_repair_groups: 0, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [], runs: [r.run_id], selected_w5_green_names: 339, bounded_w6_groups: 61, new_w6_groups: 0, whole_clause_pass: false }]);
const update = 'Checkpoint3660:exact frozen720 unchanged original ACP host load independently1/1,725 source files equal/author evidence preserved. Host old-MCP drain,permission reset,failed replacement rollback and recovery accepted bounded;no physical MCP/full ACP or current closure acceptance.638 unique runs/531 clauses/155 queue rows;339 W5 names/61 W6 groups/provider10 unchanged. No production change;writer topology decision pending;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: 638, clauses: 531, queue: 155, captured_files: c.files.length, current_drift: currentDrift }));
