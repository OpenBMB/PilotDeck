import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 677);
const root = join(artifacts, 'r3300-ao-plan-input-4130-a'), run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 1); assert.equal(run.counts.fail, 1); assert.equal(types.diagnostics, 0); assert.deepEqual(run.drift, []);
assert.ok(read(run.artifact).includes('One admitted plan must not combine original parsed body with late caller metadata'));
assert.ok(read(run.artifact).includes('"stored_title":"Late title"')); assert.ok(read(run.artifact).includes('"writes":1,"upserts":1'));
const manifest = JSON.parse(read(run.candidate)); for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; }
const evidence = { id: 'W5-4140-AO-PLAN-INPUT', defect_id: 'W5-AO-23', status: 'OPEN_AUTHOR_COUNTEREXAMPLE',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  source_anchors: [anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'parsed = parsePlanMarkdown(input.content'),
    anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'const filePath = await ctx.planStore.writePlanMarkdown'),
    anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'title: input.title.trim()'),
    anchor('src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', 'dedupeKey: input.dedupeKey.trim()'),
    anchor('docs/architecture/module-entity-contract.zh.md', '输入是否只读'), anchor('docs/architecture/module-entity-contract.zh.md', '输入不可变、重复操作、并发排空')],
  proven: 'Original discovery tool parses input.content synchronously,then awaits held original native Markdown write;caller replaces metadata and content. Exactly one write/upsert persists original valid body with late title/summary/rationale/dedupe.Before release no cold index record/no ctx.plan;afterward cold native record/Markdown prove mixed command,not parsing failure.0/1 strict0/1349.',
  remaining: 'Direct public tool execute only;not full AgentLoop/ToolRuntime/wire mutation or scheduling proof. No concurrent quota defect claimed:isConcurrencySafe=false. No crash atomicity,external effect,retired-context cancellation or durable entity completeness inference.',
  production_edits: [], repair_authorized: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/ao-plan-input-4140.json'), JSON.stringify(evidence, null, 2));
add(join(base, 'reviews/ao-plan-input-4140.md'), `# W5 AO Plan Input4140

W5-AO-23 OPEN_AUTHOR_COUNTEREXAMPLE. ${evidence.proven}

The input-readonly/default and explicit input-immutability evidence contract applies to this public command boundary. One admitted plan should use one owned command through parse,Markdown and index metadata. A minimum future repair would capture metadata/content once before the first await and reuse them consistently;no repair is authorized here. Existing quota,exact Error propagation and partial-persistence behavior4050 must remain explicit. ToolRuntime source passes executeInput to tool.execute but actual shared-runtime caller-mutation behavior is unexecuted and not accepted from source alone.

${evidence.remaining}

678 runs/531 clauses/177 parents/186 queue;95 detailed/82 remaining.359 selected W5 green names/64 W6 repaired groups/provider10/original67/1096 unchanged. CR16 remains author-fixed pending W4;desktop cleanup red remains open. No new production edit;all prior reds retained. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), [{ ...evidence.run, review_report: 'reviews/ao-plan-input-4140.md', disposition: evidence.status }]);
append(join(base, 'defects.jsonl'), [{ id: evidence.defect_id, status: evidence.status, owner: 'W5 Always-On;coordinator repair delegation/W4 review pending',
  source: 'src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', summary: 'One admitted plan persists original parsed Markdown with late caller metadata after native write wait',
  first_red: run.run_id, report: 'reviews/ao-plan-input-4140.md', evidence, production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W4', status: 'OPEN_AUTHOR_COUNTEREXAMPLE_NO_REPAIR_AUTHORIZATION', defect_id: evidence.defect_id,
  report: 'reviews/ao-plan-input-4140.md', request: 'Review direct tool admitted command mixture4130-a0/1 strict0/1349;select narrow repair delegation before production edit', cross_chat_message_sent: false, whole_clause_pass: false }]);
const target = ['always-on/CALL', 'always-on/LIFE', 'always-on/PERSIST', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue; row.ao_plan_input_4140 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); }
const index = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(index).trimEnd().split('\n')) { const row = JSON.parse(before); if (!target.includes(row.parent_id)) continue; row.ao_plan_input_4140 = { report: 'reviews/ao-plan-input-4140.md', status: evidence.status, remaining: evidence.remaining, whole_clause_pass: false }; replace(index, before, JSON.stringify(row)); }
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_red: evidence.defect_id, w5_runs: 678, queue_rows: 186, whole_clause_pass: false }]);
for (const name of ['W5-register-ao-input-4140.mjs', 'W5-validate-checkpoint-4120.mjs']) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', name)]);
// Recheck preserved original receipts without rerunning any behavior.
let preserved = 0;
for (const review of rows(join(base, 'reviews/frozen-shutdown-document-4090.jsonl'))) for (const p of review.run.preserved) {
  assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); preserved++;
}
assert.equal(preserved, 14);
const update = 'Checkpoint4140:new W5-AO-23 direct plan tool input mixture4130-a0/1 strict0/1349:one native write/upsert retains original parsed body but persists late caller metadata. No production repair authorization;local coordinator/W4 request only.678 runs/531 clauses/186 queue,95 detailed/82 remaining;359 W5 names/64 W6 groups/provider10/original67/1096. Frozen W6 originals14 still bytes/mtime intact;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
const registered = rows(join(base, 'runs.jsonl')); assert.equal(registered.length, 678); assert.equal(new Set(registered.map(r => r.run_id)).size, 678);
assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 186);
execFileSync('git', ['diff', '--check', '--', 'src/cron/runtime/CronRuntime.ts', 'tests/nonfrontend-conformance/W5-*', 'docs/plan/nonfrontend-conformance/W5'], { cwd });
console.log(JSON.stringify({ runs: 678, queue: 186, red: evidence.defect_id, focused_types: 0, goal: 'ACTIVE' }));
