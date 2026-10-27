import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-cron-config-boundaries-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 3); assert.deepEqual(run.drift, []);
const currentDrift = candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
assert.deepEqual(currentDrift, []);
const typecheck = join(root, 'typecheck-2400.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => row.run_id !== run.run_id)
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(assertions.every(name => !historical.has(name)));
const entry = { id: 'W5-2400-cron-config-boundaries', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['cron/CONF/BEHAVIOR', 'cron/CONF/BOUNDARY', 'cron/RUNTIME/BOUNDARY'],
  source: ['src/cron/config/parseCronConfig.ts', 'src/pilot/config/loadPilotConfig.ts', 'src/pilot/config/PilotConfigStore.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions,
  covered: 'Parser distinguishes absent and five malformed sections with exact fatal diagnostics, executes eighteen strict positive integer boundary combinations, timezone trim/invalid-string fallback, boolean admission, unknown fields, input/default independence. Whole original loader and store statements run via TypeScript/VM with real ESM dependencies and W5 native YAML files. Four malformed YAML Cron values propagate exact fatal code/path/severity/recoverable; invalid numeric/timezone warnings retain defaults. Fatal reload retains exact active snapshot/version, no event and fatal diagnostic; valid timeout2 to3 publishes one exact old/new event, version+1, changedPaths cron.runTimeoutMinutes and next-runtime class, clears old fatal.',
  remaining: 'Revision helper is controlled constant plus JSON serialization, no digest calculation or revision identity proof. VM execution is not native module-loader/full boot/watcher acceptance. No provider/network call, live Cron reconfiguration, physical timeout enforcement, shared config write, full assembly or current whole dependency closure acceptance.',
  existing_evidence_reused: '0503 parser baseline already covers invalid IANA timezone/negative concurrency/unknown warning;0650 concurrency/timezone native consumer,0655 timeout request consumer,1400 disabled tick remain historical bounded evidence. These suites were not rerun or recounted.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length, current_drift: currentDrift,
  report: 'reviews/cron-config-boundaries-2400.md', independent_review: 'W4 pending', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Cron Config Boundaries 2400\n\nAUTHOR_EXECUTED_BOUNDED a3/3/types0.\n\n' + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.existing_evidence_reused
  + '\n\nAll' + candidate.files.length + ' captured files equal current at binding. Three new distinct names282 to285; historical41 first-red assertions/31 findings/38 bounded W6 groups unchanged. No product defect or production edit. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.cron_config_2400); count++;
  row.cron_config_2400 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 285, whole_clause_pass: false }));
add(join(root, 'validation-2400.json'), JSON.stringify({ run_id: 'W5-2400-cron-config-validation', started_at,
  finished_at: new Date().toISOString(), exit_code: 0, tests: 3, captured_files: candidate.files.length, current_drift: currentDrift,
  clause_attachments: count, type_diagnostics: 0, unique_selected_green_names: 285, historical_first_red_assertions: 41,
  findings: 31, accepted_bounded_w6_groups: 38, whole_clause_pass: false, current_whole_dependency_closure_accepted: false,
  goal_complete: false }, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ names: assertions, captured_files: candidate.files.length, clause_attachments: count, unique_selected_green_names: 285 }));
