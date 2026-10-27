import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen669-a'), read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 3]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
const prior = JSON.parse(read(join(base, 'reviews/w6-web-knowledge-2940.jsonl')).trim()); assert.equal(prior.disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
const relations = ['ui/server/index.js', 'ui/server/services/server-startup.js', 'src/composition/localKnowledgeRuntime.mjs'];
for (const file of relations) assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair668', file)).equals(readFileSync(join(root, file))), file);
for (const row of prior.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
const entry = { id: 'W5-3050-W6-NATIVE-WEB-SUPPLEMENT', disposition: 'ACCEPTED_BOUNDED_SUPPLEMENT', source_request: 'W6-WEB-NATIVE-SIGNAL-EXIT-669',
  report: 'reviews/w6-native-web-3050.md', run_id: run.run_id, artifact: run.artifact, frozen: run.source, counts: [3], copied_files: run.comparisons.length,
  reused_review: prior.report, retained_relations: relations, historical_logs_reverified: prior.preserved.length,
  covered: 'Actual owned native Node host child runs complete original Web startServer AST declaration with native process/exit, original startup helpers and W3 runtime. Parent sends OS SIGTERM plus SIGINT during readiness cancellation;separate original listen and stop-cleanup failure scenes run. Native simulated KM Node child receives original Python module args and holds TERM completion until owned file release. Before release both host and service PIDs are live, host exitCode/signalCode null and owner lock retained. After release actual host close reports0/1/1 signal-null, service PID ESRCH/lock absent;successful original runtime.stop writes exact child PID before host exit, original listen and cleanup diagnostics separate. No fixture/provider/source modifications.',
  remaining: 'This strengthens native OS signal/exit ordering for extracted original Web function only;not full ui/server module initialization,actual Web listener/watchers,actual Python/knowledge-core,CLI native signals,15s escalation/descendants/declaration graph/original business receipt. Controlled host dependencies and Node service remain explicit.668 production equals669;2940 first-red/11 Web controls reused without rerun.',
  current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  counting: 'Supplement to previously independently bounded668 repair;zero new W6 repair groups.319 selected W5/54 W6 groups/historical41 first reds31 findings unchanged.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Native Web Supplement 3050\n\nACCEPTED_BOUNDED_SUPPLEMENT3/3 exit0,no repair recount.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\nThree production relations equal668,four historical logs reverified bytes/mtime,captured' + entry.copied_files + ' files/current drift' + JSON.stringify(entry.current_drift) + '. ' + entry.counting + '\n\nNo production edit/provider send/shared build/cross-chat message. Goal active.\n');
const runsFile = join(base, 'runs.jsonl'), before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.disposition, source_request: entry.source_request, report: entry.report, bounded_w6_groups: 54,
  reused_review: prior.report, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 54, selected_w5_green_names: 319, new_groups: 0, whole_clause_pass: false });
const update = 'Checkpoint3050: frozen669 native Web host supplement independently3/3,actual OS SIGTERM+SIGINT and physical host exit0/1/1 after owned simulated-KM child closes/lock releases. Three production relations equal668/four historical logs retained;2940 reused,no CLI/Web11 rerun or repair recount.319 W5/54 W6 groups unchanged. Extracted Web function/controlled dependencies/Node service limits retained;actual Python/full Web/CLI signals remain open. Goal active.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-3050.json'), JSON.stringify({ exit_code: 0, counts: entry.counts, copied_files: entry.copied_files, retained_relations: 3, historical_logs_reverified: 4,
  bounded_w6_groups: 54, selected_w5_green_names: 319, new_groups: 0, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counts: entry.counts, files: entry.copied_files, new_groups: 0, groups: 54 }));
