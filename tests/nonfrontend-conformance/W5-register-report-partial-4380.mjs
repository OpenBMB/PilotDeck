import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 694); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 198);
const runs = ['a', 'b'].map(s => { const root = join(artifacts, 'r3300-ao-report-partial-write-4370-' + s), r = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(r.exit_code, s === 'a' ? 1 : 0); assert.equal(r.counts.pass, s === 'a' ? 0 : 2); assert.deepEqual(r.drift, []);
  const types = JSON.parse(read(join(root, 'focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
  return { ...r, receipt: join(root, 'receipt.json'), focused_types: types, classification: s === 'a' ? 'FIXTURE_NAMED_BUILTIN_EXPORT_NOT_SYNCED' : 'AUTHOR_EXECUTED_PARTIAL_WRITE_CHARACTERIZATION' }; });
for (const file of JSON.parse(read(runs[1].candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(runs[1].cwd, file))), file);
const report = 'reviews/report-partial-write-4380.md', structured = 'reviews/report-partial-write-4380.json';
const evidence = { id: 'W5-4380-REPORT-PARTIAL-WRITE', status: 'AUTHOR_CHARACTERIZATION_PENDING_W4_REVIEW', runs,
  proven: 'Public report tool through native DiscoveryReportStore reaches exact destination writeFile. Injected actual prefix overwrite followed by Error/undefined preserves exact rejection,one write attempt,no automatic retry. ctx.report remains previous successful object/markdown while cold file contains only replacement prefix. Retired call refuses before another write;fresh native store plus explicit recovery overwrites complete report at original run path and updates live report once.',
  correction_to_4180: '4150 last-success bytes/mtime preservation is only pre-write port refusal. It does not apply to native partial destination writes. DiscoveryReportStore writes destination directly without rename/transaction.',
  remaining: 'Injected settled partial write followed by refusal,not OS disk-full/crash or true short syscall. No atomic rollback/automatic retry requirement inferred and no new unconditional defect. Full killed AgentLoop recovery,durable query gaps and event authority remain separate.',
  source_anchors: ['src/always-on/storage/DiscoveryReportStore.ts:writeReport', 'src/always-on/tool/AlwaysOnReportTool.ts:ctx.report assignment after awaited write'],
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Report Partial Write4380\n\n' + evidence.proven + '\n\n' + evidence.correction_to_4180 + '\n\n' + evidence.remaining + '\n\n4370-a0/2 retains fixture failure:fs.promises replacement did not reach named ESM writeFile binding.4370-b syncBuiltinESMExports reaches exact native boundary and passes2/2;both strict noEmit0/1350,original a retained. No production edit or new defect.696 unique W5 runs/376 selected names/66 W6 groups/199 queue/177 detailed. Provider10/original67 and1096 unchanged;goal ACTIVE.\n');
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report })));
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!['always-on/CALL', 'always-on/LIFE', 'always-on/PERSIST', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'].includes(parent)) continue;
  if (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR')) continue;
  row.report_partial_write_4380 = { report, structured, covered: evidence.proven, correction: evidence.correction_to_4180, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4;W5 AO author', status: evidence.status, report,
  request: 'Review4370-b native partial-write Error/undefined characterization2/2;preserve prior report in-memory versus partial cold file distinction,no atomicity/automatic-retry claim.', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, new_runs: runs.map(r => r.run_id), production: [], w5_runs: 696, selected_w5_green_names: 376,
  bounded_w6_repaired_groups: 66, queue_rows: 199, detailed_parents: 177, whole_clause_pass: false }]);
const update = 'Checkpoint4380:AO native report partial-write4370-b2/2 strict0/1350 preserves exact Error/undefined but cold destination partial while live report remains prior success;explicit fresh-store recovery succeeds. a0/2 named-built-in fixture failure retained.4180 pre-write preservation scope narrowed explicitly.696 runs/376 W5 names/66 W6 groups/199 queue/177 detailed,goal ACTIVE;23:46 stable813/818/825 independent reviews next,no real channel sends.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 696, names: 376, queue: 199, goal: 'ACTIVE' }));
