import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/r1710-frozen668-a'), read = file => readFileSync(file, 'utf8'), run = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.executions.map(row => [row.exit_code, row.passing.length]), [[0, 11], [0, 0]]);
for (const { file } of run.comparisons) assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(join(root, file))), file);
for (const row of run.preserved) { assert.ok(readFileSync(row.original).equals(readFileSync(row.copy))); assert.equal(statSync(row.original).mtime.toISOString(), row.original_mtime); }
const testFile = 'tests/nonfrontend-conformance/W6-remediation-web-knowledge-process.spec.mjs';
const test666 = read(join(artifacts, 'W6/remediation/repair666', testFile)), test668 = read(join(root, testFile));
assert.ok(test668.startsWith(test666)); assert.equal((test668.slice(test666.length).match(/\btest\(/g) ?? []).length, 1);
const relations = ['src/cli/pilotdeck.ts', 'src/cli/PilotDeckServerBootstrapBundle.ts', 'src/composition/localKnowledgeRuntime.mjs',
  'tests/nonfrontend-conformance/W6-remediation-knowledge-process-host.spec.mjs'];
for (const file of relations) assert.ok(readFileSync(join(artifacts, 'W6/remediation/repair663', file)).equals(readFileSync(join(run.source, file))), file);
const cli = JSON.parse(read(join(base, 'reviews/w6-knowledge-process-2910.jsonl')).trim()); assert.equal(cli.disposition, 'ACCEPTED_BOUNDED_EVIDENCE');
assert.equal((read(join(root, 'web-knowledge-red664.log')).match(/^not ok /gm) ?? []).length, 4);
assert.equal((read(join(root, 'web-knowledge666.log')).match(/^not ok /gm) ?? []).length, 1);
const entry = { id: 'W5-2940-W6-WEB-KNOWLEDGE-REVIEW', disposition: 'ACCEPTED_BOUNDED_EVIDENCE', source_request: 'W6-WEB-KNOWLEDGE-STARTUP-668',
  report: 'reviews/w6-web-knowledge-2940.md', run_id: run.run_id, artifact: run.artifact, frozen: run.source, counts: [11], syntax_exit: 0,
  copied_files: run.comparisons.length, preserved: run.preserved, retained_relations: relations, expanded_test_prefix_666_preserved: true, reused_cli_review: cli.report,
  covered: 'Complete original ui/server/index.js startServer AST declaration, original server-startup helpers and unchanged W3 runtime with nine native owned Node service scenes: listen/watcher failure, readiness cancellation, stop refusal, cancel after held listen/watcher/config, cancel plus stop refusal and signal plus real error. Each retains pending host/empty exit intents/live native PID/owner lock until gated physical close; competing manager refuses. Then PID ESRCH/lock absent/log retained and exactly one final exit intent, exact independent primary/cleanup diagnostics and no startup listeners. Database-stage cancellation never launches KM/listen. Successful controlled startup transfers one callback per signal and coalesces both signals into one held knowledge stop, exits0 afterward. Separate original index syntax exits0.',
  repair: 'Original6644 first-reds and666 remaining database cancellation red retained. Source change gives startup catch sole exit ownership, cancellation identity uses original AbortSignal reason, cleanup diagnostic remains separate and finally removes startup callbacks; checks after asynchronous startup stages fence successor work. Expanded666 entire test prefix unchanged in668, only successful control appended. CLI main/bootstrap/native runtime/test equal reviewed663, so2910 reused without CLI rerun.',
  remaining: 'AST/VM host process EventEmitter and process.exit are controlled; native owned Node service receives Python arguments but is not actual Python/knowledge-core. No actual OS Web/CLI signal delivery, Web process exit, server/watcher cleanup beyond KM, escalation/descendants/declaration graph/business receipt/plugin revocation acceptance. No current full host dependency/build claim;W3 original owner/facts remain open. Windows user excluded/not tested.',
  current_drift: run.comparisons.filter(({ file }) => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))).map(({ file }) => file),
  counting: 'One bounded W6 repair group53 to54; native CLI regressions reused, not new group. W5 selected316/historical41 first reds31 findings unchanged.',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(file, row) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(row)); }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Frozen Web Knowledge Startup Review 2940\n\nACCEPTED_BOUNDED_EVIDENCE11/11 plus separate syntax exit0.\n\n' + entry.covered + '\n\n' + entry.repair + '\n\n' + entry.remaining + '\n\nCaptured ' + entry.copied_files + ' files/current drift ' + JSON.stringify(entry.current_drift) + '. ' + entry.counting + '\n\nNo production edit/provider send/shared build/cross-chat message. Goal active.\n');
const runsFile = join(base, 'runs.jsonl'), before = read(runsFile).trimEnd().split('\n').find(line => JSON.parse(line).run_id === run.run_id); assert.ok(before);
run.independent_disposition = entry.disposition; run.review_report = entry.report; replace(runsFile, before, JSON.stringify(run));
append(join(base, 'coordination-requests.jsonl'), { request_id: entry.id, status: entry.disposition, source_request: entry.source_request, report: entry.report,
  bounded_w6_groups: 54, reused_cli_review: cli.report, cross_chat_message_sent: false });
append(join(base, 'changes.jsonl'), { id: entry.id, production: [], report: entry.report, bounded_w6_groups: 54, selected_w5_green_names: 316, whole_clause_pass: false });
const update = 'Checkpoint2940: frozen668 Web knowledge startup independently bounded11/11 plus original index syntax0, nine owned native child scenes/database prelaunch cancellation/successful signal coalescing. Original666 expanded prefix unchanged/four663 CLI source-runtime-test relations equal and2910 reused/no rerun;four historical logs preserved. One W6 group53 to54;W5 selected316/historical41 reds31 findings unchanged. EventEmitter/exit controlled, actual OS signals/real Python/Web watcher release remain open. Goal active.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md', 'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
add(join(root, 'validation-2940.json'), JSON.stringify({ exit_code: 0, counts: entry.counts, syntax_exit: 0, copied_files: entry.copied_files, retained_relations: 4,
  expanded_test_prefix_preserved: true, preserved_logs: 4, bounded_w6_groups: 54, selected_w5_green_names: 316, whole_clause_pass: false }, null, 2));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ counts: entry.counts, syntax: 0, files: entry.copied_files, groups: 54 }));
