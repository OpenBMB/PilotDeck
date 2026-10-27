import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen663-a'), read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 14]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const row of run.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
const oldTest = read(join(artifacts, 'W6/remediation/repair661/tests/nonfrontend-conformance/W6-remediation-knowledge-process-host.spec.mjs'));
const finalTest = read(join(root, 'tests/nonfrontend-conformance/W6-remediation-knowledge-process-host.spec.mjs'));
assert.equal(finalTest, oldTest.replace('readFile, rm, writeFile', 'readFile, rm, rmdir, writeFile').replace('await rm(root, { recursive: false })', 'await rmdir(root)'));
const oldSource = read(join(artifacts, 'W6/remediation/repair661/src/cli/pilotdeck.ts'));
assert.equal(read(join(root, 'src/cli/pilotdeck.ts')), oldSource.replace('    const disposeWithKnowledge = async () => {',
  "    const disposeWithKnowledge = async () => {\n      process.removeListener('SIGINT', abortKnowledgeStartup);\n      process.removeListener('SIGTERM', abortKnowledgeStartup);"));
const originalRuntime = join(artifacts, 'W6/remediation/repair661/src/composition/localKnowledgeRuntime.mjs');
assert.ok(readFileSync(originalRuntime).equals(readFileSync(join(root, 'src/composition/localKnowledgeRuntime.mjs'))));
const red = read(join(root, 'knowledge-process-red661.log')); assert.equal((red.match(/^not ok /gm) ?? []).length, 4); assert.equal((red.match(/failed host releases startup SIGINT listener/g) ?? []).length, 4);
const entry = { id: 'W5-2910-W6-KNOWLEDGE-PROCESS-REVIEW', disposition: 'ACCEPTED_BOUNDED_EVIDENCE', source_request: 'W6-KNOWLEDGE-PROCESS-STARTUP-LISTENERS-663',
  report: 'reviews/w6-knowledge-process-2910.md', run_id: run.run_id, artifact: run.artifact, frozen: run.source, counts: [14], copied_files: run.comparisons.length,
  preserved: run.preserved, retained_relations: ['661 test plus only empty-directory cleanup correction', '661 main plus exactly two removeListener calls', '661 W3 native runtime unchanged'],
  covered: 'Original CLI main and PilotDeckServerBootstrapBundle source execute in VM with controlled Gateway/automation/server dependencies and process EventEmitter; original W3 startLocalKnowledgeRuntime launches an owned executable Node service using original Python module/port arguments and loopback readiness. Gateway-ready failure, automation failure plus Gateway-disposal failure, server-listen failure and SIGTERM-during-startup all retain pending host/native PID/owner lock and defer telemetry until gated child close. Competing manager refuses lock. On close, PID is ESRCH/lock absent/service.log retained, exact primary Error or AbortError preserved, cleanup occurs once, unsubscribe precedes automation stop, and both startup listeners are gone. Ten original CLI/TUI/falsy-cleanup controls also pass.',
  repair: 'Original661 four effective first-red failures reach final SIGINT listener assertion after preceding lifecycle assertions. Final production differs by exactly two removals inside disposeWithKnowledge. Test assertions/body unchanged except rm(empty directory) to rmdir in fixture cleanup/import. W3 runtime unchanged. Four historical logs bytes/mtime retained,659/660 setup and662 cleanup failures excluded.',
  remaining: 'Actual Python/knowledge-core, native CLI OS signal delivery, web host, physical 15s escalation/kill refusal/descendants/readiness transport failure/declaration graph remain unproven. No Gateway/automation concrete implementation behavior inferred from controlled dependencies. W3 OB076 partial/OB077 original receipt and OB079 revocation remain open. No full affected main/build rerun or whole-host acceptance.',
  current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  counting: 'One bounded W6 repair group52 to53. W5 selected315/historical41 first reds31 findings unchanged.', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Knowledge Process Review 2910\n\nACCEPTED_BOUNDED_EVIDENCE14/14 exit0.\n\n' + entry.covered + '\n\n' + entry.repair + '\n\n' + entry.remaining + '\n\nCaptured ' + entry.copied_files + ' files, current drift ' + JSON.stringify(entry.current_drift) + '. ' + entry.counting + '\n\nNo production edit/provider send/shared build/cross-chat message. Goal active.\n');
const runsFile = join(base, 'runs.jsonl'), before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.disposition, source_request: entry.source_request, report: entry.report, bounded_w6_groups: 53, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 53, selected_w5_green_names: 315, whole_clause_pass: false });
const update = 'Checkpoint2910: frozen663 knowledge-process startup listener repair independently bounded14/14, four native owned Node child rollback scenes plus ten prior cleanup controls. Exact two-line source repair/only fixture directory cleanup change/original W3 runtime unchanged, four historical logs preserved. One W6 group52 to53;W5 selected315/historical41 reds31 findings unchanged. Actual Python/native CLI signals/web/escalation/declaration graph/unknown receipt remain open. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
add(join(root, 'validation-2910.json'), JSON.stringify({ exit_code: 0, counts: entry.counts, copied_files: entry.copied_files, retained_relations: 3, preserved_logs: 4,
  bounded_w6_groups: 53, selected_w5_green_names: 315, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counts: entry.counts, files: entry.copied_files, groups: 53 }));
