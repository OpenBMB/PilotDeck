import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 668);
const runs = ['a', 'b'].map(suffix => {
  const root = join(artifacts, 'r3300-ao-plan-persistence-4040-' + suffix);
  const r = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
  assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, 3); assert.deepEqual(r.drift, []);
  assert.equal(types.diagnostics, suffix === 'a' ? 1 : 0);
  const manifest = JSON.parse(read(r.candidate));
  for (const file of manifest.files.filter(f => suffix === 'b' || f.startsWith('src/'))) {
    assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  }
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types, review_report: 'reviews/ao-plan-persistence-4050.md' };
});
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; }
const evidence = { id: 'W5-4050-AO-PLAN-PERSISTENCE', status: 'EXECUTED_BOUNDED_PERSISTENCE_AND_RETIREMENT', runs,
  source_anchors: [anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'const filePath = await ctx.planStore.writePlanMarkdown'),
    anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'const stored = await ctx.planStore.upsert(record);'),
    anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'ctx.plan = { record: stored'),
    anchor('src/always-on/runtime/AlwaysOnRunContextRegistry.ts', 'this.contexts.delete(sessionKey);'),
    anchor('src/always-on/storage/DiscoveryPlanStore.ts', 'await this.writeIndex(index);')],
  proven: 'Native plan store and original tool: held Markdown failure preserves exact Error and never calls index/upserts or publishes ctx.plan; explicit retry alone persists. Held native writeIndex refusal leaves exact Markdown bytes/mtime but no cold index record or ctx.plan; explicit retry commits one record. Admitted write continues after unregister, next call refuses before a second storage call, captured context publishes once and cold record/Markdown survive.',
  remaining: 'Controlled exact-method rejection before native writeIndex;no torn/partial native write or crash atomicity. Retirement is admission-only characterization,not cancellation or drain guarantee. No concurrent ToolRuntime scheduling defect claimed;isConcurrencySafe=false. No wire/provider/physical release/durable entity history completeness acceptance.',
  test: 'tests/nonfrontend-conformance/W5-ao-plan-persistence-4040.spec.ts', new_defects: [], production_edits: [], whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-plan-persistence-4050.json'), JSON.stringify(evidence, null, 2));
add(join(base, 'reviews/ao-plan-persistence-4050.md'), `# W5 AO Plan Persistence4050

The existing0503 discovery/workspace case proves one successful persistence and subsequent quota refusal. New4040-b3/3,strict0/1349 fills exact held Markdown rejection,index rejection and admitted-context retirement gaps.4040-a3/3 is retained with one test-only TypeScript narrowing diagnostic;the helper read in b fixes the diagnostic without production changes. Frozen production closure equals current at registration.

${evidence.proven}

${evidence.remaining}

No new product defect or repair acceptance. A Markdown artifact after index refusal is explicitly partial persistence,not a successful published plan or an invented atomicity guarantee. Counts668 to670 unique runs,351 to354 selected W5 green names,531 clauses/177 parents/181 queue unchanged;76 detailed/101 remain. W6 repaired groups63/provider sends10/original global67/1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), runs);
const target = ['always-on/CALL', 'always-on/LIFE', 'always-on/PERSIST', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue; row.ao_plan_persistence_4050 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); }
const index = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(index).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.includes(row.parent_id)) continue; row.ao_plan_persistence_4050 = { report: 'reviews/ao-plan-persistence-4050.md', coverage: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false }; replace(index, before, JSON.stringify(row)); }
append(join(base, 'changes.jsonl'), [{ id: evidence.id, new_runs: runs.map(r => r.run_id), w5_runs: 670, selected_w5_green_names: 354, production: [], whole_clause_pass: false }]);
const update = 'Checkpoint4050:AO plan Markdown/index rejection and admitted-context retirement4040-b3/3,strict0/1349;exact Error,explicit retry,partial Markdown without published plan,and cold persistence after unregister bounded.4040-a3/3 with one test narrowing diagnostic retained.670 runs/354 W5 names,531 clauses/181 queue,76 detailed/101 remain;no production changes,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 670, new_names: 3, goal: 'ACTIVE' }));
