import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen656-a'), read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 7], [0, 1], [0, 2]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const row of run.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
const relations = [];
for (const [snapshot, file] of [['655', 'tests/nonfrontend-conformance/W6-remediation-session-tool-rollback.spec.ts'],
  ['652', 'tests/nonfrontend-conformance/W6-remediation-knowledge-host-generation.spec.ts'],
  ['649', 'tests/nonfrontend-conformance/W6-remediation-onboarding-native-clone.spec.mjs'],
  ['648', 'ui/server/routes/onboarding.js'], ['648', 'ui/server/routes/projects.js']]) {
  assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair' + snapshot, file)).equals(readFileSync(join(root, file))), file);
  relations.push({ snapshot, file, exact_bytes_equal: true });
}
const entry = { id: 'W5-2820-W6-HOST-ROLLBACK-REVIEW', disposition: 'ACCEPTED_BOUNDED_EVIDENCE', source_request: 'W6-KNOWLEDGE-HOST-AND-TOOL-ROLLBACK-656',
  report: 'reviews/w6-host-rollback-2820.md', run_id: run.run_id, artifact: run.artifact, frozen: run.source,
  counts: [7, 1, 2], copied_files: run.comparisons.length, retained_relations: relations, preserved: run.preserved,
  repair: 'Unchanged original655 two tests now pass: actual local HTTP incompatible capability response reaches original ProjectSessionRuntimeBundle after final SessionToolCompositionBundle registry exists. Failed composition disposes only unpublished final registry, borrowed base remains active with original tool; exact reverse original lease order retained, MCP cleanup failure retains exact rollbackFailure as result_unknown aggregate cleanup cause. Five original project/tool controls pass in same serial command. Source adds rollback-only resource immediately after composition and marks toolsTransferred immediately before successful return; successful final ownership transfer is source-inspected, not new native Agent disposal proof.',
  host: 'Separate actual createLocalGateway/ProjectRuntimeRegistry/session factory controlled-model test verifies seven cold config selections and five old-generation turns: query default, explicit management, readOnly/agentMethods empty/module disable and service capability shrink/empty. Explicit restart-required preserved; disabled selections skip capability discovery; five discoveries/zero knowledge business effects. Native config/session storage and loopback service, config equality token adapter excludes integrity computation. Raw SQLite approval/malformed title/optional file/trace warnings retained; no inferred repair.',
  clone: 'Separate two original onboarding route/helper-to-native owned Node child chains for abort/timeout retain stage/lock/user limiter until original close; competing same-user request429 creates no child, exact stage/lock cleanup then successor201/publication once. Original spawn substituted owned Node, escalation manually admitted after TERM; no git/network/native HTTP transport or SSH descendants. Same648 production, supplementary coverage not another repair group.',
  remaining: 'No actual launched knowledge runtime/declaration graph/version injection/plugin hot revocation/canonical unknown-operation receipt/business no-replay acceptance. W3 OB076/079 remain partial and OB077 remains open. No repeated registry/assembly/trace/interaction/context full suites, whole-host or current full closure acceptance.',
  failed_history: '6550/2 effective original red retained.653/654 missing executionWorld fixture failures and650 auxiliary title/651 wrong hot-update expectation retained/excluded. Five exact test/source relations and five historical logs bytes/mtime verified.',
  current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  counting: 'One bounded W6 repair group51 to52 for unpublished-registry rollback. Knowledge host and clone combination supplement existing behavior/repair groups, no added groups. W5 selected313/historical41 first reds31 findings unchanged.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Host Rollback Review 2820\n\nACCEPTED_BOUNDED_EVIDENCE, separate7/7,1/1,2/2 commands exit0.\n\n' + entry.repair + '\n\n' + entry.host + '\n\n' + entry.clone + '\n\n' + entry.remaining + '\n\n' + entry.failed_history + '\n\nCaptured ' + entry.copied_files + ' files, current drift ' + JSON.stringify(entry.current_drift) + '. ' + entry.counting + '\n\nNo production edit/shared build/provider send/cross-chat message. Goal active.\n');
const runsFile = join(base, 'runs.jsonl'), before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.disposition, source_request: entry.source_request,
  report: entry.report, counts: entry.counts, bounded_w6_groups: 52, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 52, selected_w5_green_names: 313, whole_clause_pass: false });
const update = 'Checkpoint2820: frozen656 W6 unpublished-registry rollback independently bounded with original655 unchanged and five original controls7/7; separate actual Gateway knowledge selection1/1 and onboarding/native child2/2 supplement. Five retained byte relations/five historical logs preserved; copied' + entry.copied_files + 'files. One repair group51 to52, supplements not recounted.313 selected W5/historical41 reds31 findings unchanged;W3 OB076/079 partial/077 open. No provider send/production edit,goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2820.json'), JSON.stringify({ exit_code: 0, counts: entry.counts, copied_files: entry.copied_files, retained_relations: relations.length,
  preserved_logs: run.preserved.length, bounded_w6_groups: 52, selected_w5_green_names: 313, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counts: entry.counts, files: entry.copied_files, retained_relations: relations.length, groups: 52 }));
