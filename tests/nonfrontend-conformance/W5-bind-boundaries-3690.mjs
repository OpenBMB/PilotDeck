import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse); assert.equal(existing.length, 638);
const entries = [];
for (const [folder, expected, report, disposition] of [
  ['r3670-acp-tool-wire-723-a', 2, 'reviews/w6-acp-tool-wire-3690.md', 'ACCEPTED_BOUNDED_FROZEN_W6_ACP_TOOL_WIRE_SUPPLEMENT'],
  ['r3300-cron-delete-close-3680-a', 1, 'reviews/cron-delete-close-3690.md', 'AUTHOR_EXECUTED_BOUNDARY_CHARACTERIZATION_PENDING_REVIEW'],
]) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, 0);
  assert.deepEqual(r.counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
  for (const p of r.passing) assert.ok(read(r.artifact).split('\n').includes(p));
  for (const f of c.files) {
    if (folder.includes('3680') && f === 'tests/nonfrontend-conformance/W5-cron-delete-close-3680.spec.ts') {
      const emit = s => ts.transpileModule(s, { fileName: f, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
      assert.equal(emit(read(join(root, f))), emit(read(join(c.source, f))));
    } else assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(c.source, f))), f);
  }
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  r.receipt = receipt; r.review_report = report; r.independent_disposition = disposition;
  replace(receipt, before, JSON.stringify(r, null, 2));
  entries.push({ ...r, captured_files: c.files.length, current_drift: c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f)))) });
}
append(join(base, 'runs.jsonl'), entries);
const wire = { id: 'W5-3690-W6-ACP-TOOL-WIRE', evidence: entries[0], source_report: 'W6/remediation/acp-tool-wire-725.md',
  source_execution_basis: 'W6 reported direct user authorization;Coordinator20:46 named720 only', new_repair_groups: 0,
  bounded_w6_groups: 61, selected_w5_green_names: 340, current_whole_dependency_closure_accepted: false, whole_clause_pass: false };
add(join(base, 'reviews/w6-acp-tool-wire-3690.jsonl'), JSON.stringify(wire));
add(join(base, entries[0].review_report), `# W5 Independent ACP Tool Wire3690

Exact frozen723 two selected scenes independently2/2 exit0,fail/cancel/skip0,source drift0;10 captured files/own roots/serial runner,pre-run>=10GiB. Author receipt/log/manifest bytes+mtime preserved. Current AcpGatewayAdapter.ts differs from frozen723 and is not accepted by this run; full current dependency closure false. Existing ACP supplement,no new repair group;W6 groups61. Preparation722 is not recast as execution,and Coordinator20:46 dispatch is not invented for723.

Actual AcpGatewayAdapter,GatewayAcpContentProjector,AcpStdioTransport,Writable and installed SDK serialization execute against controlled Gateway facts. First writer callback and original iterator finally are separately held; no terminal precedes either. Two explicit prompts reuse same source toolCallId with distinct generated run IDs; eight serialized updates preserve session/run/tool identity,pending/in_progress/failed statuses,preview labels and detail without invented raw payload or detail status. Exactly one terminal/submit per prompt,no abort.

Foreign-run start emits no original-turn update and triggers one exact abort;terminal waits finally,then application1000/result_unknown/requiresHostCheck survives serialization. Reusing uncertain session does not resubmit. Explicit fresh session emits four own updates/terminal and is the only binding closed. Original uncertain binding makes connection stop reject result_unknown; raw warnings retained,not cleanup success. No physical stdio child/editor,model/tool/permission business execution or recovery of original unknown effect is certified. Original protocol11 exit1 and other reds remain separate. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const deletion = { id: 'W5-3690-CRON-DELETE-CLOSE', evidence: entries[1], focused_type_diagnostics: 0, focused_type_sources: 1354,
  typecheck_session: '3535 terminal exit0', initial_type_diagnostics: 4, type_only_annotations_emitted_js_equal: true,
  new_w5_names: 1, selected_w5_green_names: 340, bounded_w6_groups: 61, provider_sends: 10,
  physical_release_certified: false, independent_acceptance: false, whole_clause_pass: false };
add(join(base, 'reviews/cron-delete-close-3690.jsonl'), JSON.stringify(deletion));
add(join(base, entries[1].review_report), `# W5 Cron Delete Close3690

3680 exact1/1 exit0,fail/cancel/skip0,drift0 at execution;one test exercises descriptor-open and descriptor-closed refusal variants. Focused workspace strict noEmit0/1354. Initial four fixture inference diagnostics fixed by three explicit type annotations;captured and current emitted JS equal,so no behavior rerun. Original captured source retained. W5 names339 to340,W6 groups61/provider10 unchanged;W4 independent review pending.

Native CronRuntime/CronTaskStore plus actual InProcessGateway/SessionRouter/AgentHandle execute public deleteTask. Future task's original session is explicitly acquired without submit. Original onDispose is held. While held,native task deletion is already durable,override removed,handle draining and descriptor open,but delete and shutdown remain pending. Shutdown seals late controls and joins admitted delete even though task no longer exists in store. Release close refusal: delete returns deleted=true and stop succeeds;native history empty,handle dispose_failed,router cache empty and same key reacquisition rejects original aggregate without a second create/dispose or any business submit.

Two physical observations share that same public result:descriptor remains open if original disposal fails before closing,or EBADF if it closes then fails. Native task bytes/mtime remain unchanged during rejected reacquisition. Thus deletion receipt certifies domain removal and admitted close settlement,not physical resource release. This fills the deleteTask->releaseTaskSessionById actual consumer boundary not covered by active stopRunning1200 or AO fallback3500. No new unconditional product finding,production repair,real model/AgentSession internals or full process resource certification. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(entries[1].cwd, 'typecheck-3690.json'), JSON.stringify({ diagnostics: 0, sources: 1354, session: '3535 terminal exit0', initial_diagnostics: 4, captured_emitted_js_equal: true }, null, 2));
let links = 0; const clauses = join(base, 'clauses.jsonl');
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (!['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.delete_close_3690 = { evidence: deletion, original_remaining_preserved: row.remaining }; replace(clauses, before, JSON.stringify(row)); links++;
} assert.equal(links, 4);
append(join(base, 'coordination-requests.jsonl'), [wire, deletion].map((e, i) => ({ request_id: e.id,
  status: entries[i].independent_disposition, report: entries[i].review_report, receipt: entries[i].receipt,
  cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-3690-BOUNDARIES', production: [], runs: entries.map(r => r.run_id), selected_w5_green_names: 340, bounded_w6_groups: 61, new_w6_groups: 0, whole_clause_pass: false }]);
const update = 'Checkpoint3690:frozen723 ACP tool wire independently2/2,10 author files equal;current adapter drift excluded,no group increment.3680 actual native Cron delete->Gateway/Router/Handle close refusal1/1/types0/1354;delete+stop wait original close,deleted receipt does not certify descriptor release. Type-only correction emits equal JS.640 unique runs/531 clauses/157 queue rows;W5 names340/W6 groups61/provider10. W4 later candidates/writer topology pending;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: 640, links, queue: 157, names: 340, groups: 61 }));
