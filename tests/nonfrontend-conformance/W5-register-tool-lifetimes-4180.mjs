import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 678);
const runs = ['r3300-ao-report-persistence-4150-a', 'r3300-ao-workspace-tool-4160-a', 'r4170-sdk-mirror-770-a'].map((id, i) => {
  const root = join(artifacts, id), r = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, [3, 2, 2][i]); assert.deepEqual(r.drift, []);
  const manifest = JSON.parse(read(r.candidate)); for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  const types = i < 2 ? JSON.parse(read(join(root, 'focused-types-3810.json'))) : undefined; if (types) assert.equal(types.diagnostics, 0);
  return { ...r, receipt: join(root, 'receipt.json'), ...(types ? { focused_types: types } : {}), review_report: 'reviews/tool-lifetimes-4180.md' };
});
for (const p of runs[2].preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const authorTypes = JSON.parse(read('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/sdk-types771.json'));
assert.equal(authorTypes.summary.diagnostics, 0); assert.equal(authorTypes.noEmit, true);
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; }
const evidence = { id: 'W5-4180-AO-TOOL-LIFETIMES', status: 'AUTHOR_EXECUTED_BOUNDED_REFUSAL_AND_RETIREMENT', runs: runs.slice(0, 2),
  source_anchors: [anchor('src/always-on/tool/AlwaysOnReportTool.ts', 'const filePath = await ctx.reportStore.writeReport'),
    anchor('src/always-on/tool/AlwaysOnReportTool.ts', 'ctx.report = { markdown:'), anchor('src/always-on/tool/AlwaysOnWorkspaceTool.ts', 'ctx.handle = prepared.handle;'),
    anchor('src/always-on/workspace/WorkspaceProviderRegistry.ts', 'const handle = await provider.prepare(input);')],
  proven: '4150 report3/3 strict0/1349:Error/undefined original storage refusals preserve prior committed report reference/bytes/mtime;explicit retry alone replaces it. Admitted write uses parsed original content despite caller mutation,completes after unregister,next call refuses before storage;fallback metadata/path original. Execution context without reportStore refuses before write.4160 workspace2/2 strict0/1349:auto and explicit provider prepare reject exact Error/undefined;explicit retry creates original native SnapshotCopy once,repeat refuses;admitted preparation completes after unregister,next call refuses;source tree unchanged and test-owned snapshots disposed.',
  remaining: 'Controlled rejection before native storage/copy;no partial filesystem write/copy failure guarantee. Registry retirement checks only admission,no cancellation/drain assertion. Workspace tool itself does not link cycle/state;full DiscoveryFire composition retains ownership. No concurrent ToolRuntime quota claim,native GitWorktree/Windows/provider profile or durable history acceptance.',
  production_edits: [], whole_clause_pass: false };
const sdk = { id: 'W5-4180-SDK-MIRROR770', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_MIRROR_RETURN', run: runs[2],
  source_anchors: [anchor('packages/sdk/src/client.ts', 'async return(): Promise<IteratorResult<PilotDeckMessage>>'),
    anchor('packages/sdk/src/client.ts', 'this.flushMirror(), this.closeHostedHooks()'), anchor('packages/sdk/src/client.ts', 'await store.append({ projectKey, sessionId }, batch)')],
  proven: 'Actual createQueryWithTransport controlled transport/store;for-await break waits original held batched mirror success or failure. One close/append/stream read,exact connect/new_session/submit_turn,no business replay;original event scope/session/run/sequence/timestamp retained;result_unknown recovery unchanged. Independent2/2,17 frozen/current inputs equal;original generator emitted three W3 protocol files only in W5 candidate;9 author records preserved.',
  remaining: 'Mirror failure is caught/logged best-effort;completion is not persistence/business success. No native socket/provider cancellation,Gateway durable transcript or all concurrent next/return schedules. Author771 noEmit0/316 provenance only,no W5 type rerun. Characterization adds no repaired-group count.',
  author_types: { path: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/sdk-types771.json', diagnostics: 0, independent_rerun: false }, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/tool-lifetimes-4180.jsonl'), [evidence, sdk].map(JSON.stringify).join('\n'));
add(join(base, 'reviews/tool-lifetimes-4180.md'), `# W5 AO Tool Lifetimes And SDK Mirror4180

${evidence.proven}

${evidence.remaining}

SDK mirror770 independently ACCEPTED_EXACT_FROZEN_BOUNDED_MIRROR_RETURN. ${sdk.proven}

${sdk.remaining}

Report command content is parsed before storage await and tested isolated from late caller content replacement,unlike open AO23 plan metadata mixture. No cross-domain generalization. Native report repeated success may replace its run file;the explicit tested refusal preserves last success. No invented single-report quota.

678 to681 unique W5 runs;359 to364 selected W5 green names(+3report,+2workspace).531 clauses/177 parents/188 queue;95 detailed/82 remain.64 W6 repaired groups/provider10/original67/1096 unchanged. New W5 only reports/tests/artifacts;production untouched this batch,CR16 exact earlier candidate remains pending W4. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), runs.map((r, i) => i === 2 ? { ...r, independent_disposition: sdk.status } : r));
const target = ['always-on/CALL', 'always-on/LIFE', 'always-on/PERSIST', 'always-on/CONF', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue; row.tool_lifetimes_4180 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); }
const index = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(index).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.includes(row.parent_id)) continue; row.tool_lifetimes_4180 = { report: 'reviews/tool-lifetimes-4180.md', coverage: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false }; replace(index, before, JSON.stringify(row)); }
append(join(base, 'coordination-requests.jsonl'), [
  { request_id: evidence.id, owner: 'W4', status: evidence.status, report: 'reviews/tool-lifetimes-4180.md', request: 'Review bounded public report/workspace native refusal,retry and context retirement assertions;no full lifetime acceptance', cross_chat_message_sent: false, whole_clause_pass: false },
  { request_id: sdk.id, owner: 'Coordinator/W6 SDK', status: sdk.status, report: 'reviews/tool-lifetimes-4180.md', request: 'Exact770 independent2/2 mirror-return characterization accepted;no repaired-group increment/native transcript guarantee', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-4180-TOOL-LIFETIMES', production: [], new_runs: runs.map(r => r.run_id), w5_runs: 681, selected_w5_green_names: 364,
  bounded_w6_repaired_groups: 64, queue_rows: 188, whole_clause_pass: false }]);
const update = 'Checkpoint4180:public AO report4150 3/3 and workspace4160 2/2 strict0/1349 each:exact Error/undefined refusals,explicit retry,native persistence/snapshot and admitted retirement boundaries. SDK770 independently2/2,17 frozen/current files equal,9 author preservation records intact,original three-file generator W5 candidate only.681 runs/364 W5 names/64 W6 groups/188 queue;95 detailed/82 remain,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 681, queue: 188, names: 364, goal: 'ACTIVE' }));
