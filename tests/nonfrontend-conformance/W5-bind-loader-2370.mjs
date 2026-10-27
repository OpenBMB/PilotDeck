import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-config-loader-c';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const started_at = new Date().toISOString();
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 2); assert.deepEqual(run.drift, []);
const currentDrift = candidate.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
const source = ['src/pilot/config/loadPilotConfig.ts', 'src/pilot/config/PilotConfigStore.ts', 'src/always-on/config/parseAlwaysOnConfig.ts'];
for (const file of [...source, ...candidate.tests]) assert.ok(!currentDrift.includes(file), file);
const typecheck = join(root, 'typecheck-2370.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const runs = jsonl(join(base, 'runs.jsonl'));
for (const suffix of ['a', 'b']) assert.equal(runs.find(row => row.run_id === 'W5-0503-ao-config-loader-' + suffix).exit_code, 1);
const historical = new Set(runs.filter(row => !/^W5-0503-ao-config-loader-/.test(row.run_id))
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(assertions.every(name => !historical.has(name)));
const entry = { id: 'W5-2370-ao-config-loader', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CONF/BEHAVIOR', 'always-on/CONF/BOUNDARY', 'always-on/RUNTIME/BOUNDARY'], source,
  test: candidate.tests[0], run_id: run.run_id, candidate: run.candidate, artifact: run.artifact, assertions,
  covered: 'Whole original loader/store statements transpiled into VM with real ESM dependencies and native W5 YAML files. Fatal trigger/projects/project entry diagnostics propagate PilotConfigError with exact code/path/severity/recoverable. Warning-only dailyBudget/language returns defaults. Invalid Always-On reload leaves exact active snapshot and version, publishes zero events and retains diagnostic; next valid zero-budget reload increments version once, publishes exact old/new snapshots and changed path classified next-runtime, clears old fatal diagnostic.',
  remaining: 'Configuration revision helper is a controlled constant with JSON serialization, no digest computation; cannot accept revision identity/collision/redaction behavior. Original loader/store VM is not native module-loader/full boot or watcher acceptance. Real parser/dependencies and native fixture YAML, no model/provider request, shared config write or public live reconfiguration. Cross-owner config implementation unchanged.',
  fixture_attempts: ['W5-0503-ao-config-loader-a', 'W5-0503-ao-config-loader-b'],
  fixture_limits: 'a failed before assertions because CommonJS dependency loader hit existing memory top-level await; b loaded ESM but fixture omitted required controlled model apiKey, so provider rejection preceded Always-On. c adds nonsecret fixture key and passes2/2. Both failed logs/candidates retained; no product defect counted.',
  typecheck, focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length, current_drift: currentDrift,
  independent_review: 'W4 pending', report: 'reviews/ao-config-loader-2370.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Always-On Config Loader 2370\n\nAUTHOR_EXECUTED_BOUNDED final c2/2/types0.\n\n'
  + entry.covered + '\n\n' + entry.remaining + '\n\n' + entry.fixture_limits + '\n\nCurrent capture drift: '
  + (currentDrift.join(', ') || 'none at binding') + '. Two unique names280 to282; historical41 first reds/31 findings/35 bounded W6 groups retained. Goal active.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_loader_2370); count++;
  row.ao_loader_2370 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 282, whole_clause_pass: false }));
const validation = { run_id: 'W5-2370-loader-validation', started_at, finished_at: new Date().toISOString(), exit_code: 0,
  tests: 2, captured_files: candidate.files.length, current_drift: currentDrift, clause_attachments: count, type_diagnostics: 0,
  original_fixture_failures_retained: true, new_names: assertions, unique_selected_green_names: 282,
  historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 35,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false };
add(join(root, 'validation-2370.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
