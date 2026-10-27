import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-automation-provider-original-a';
const read = file => readFileSync(file, 'utf8'), jsonl = file => read(file).trimEnd().split('\n').map(JSON.parse);
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.equal(run.passing.length, 7); assert.deepEqual(run.drift, []);
assert.deepEqual(candidate.files.filter(file => !existsSync(join(cwd, file)) || !readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))), []);
const assertions = run.passing.map(line => line.replace(/^ok \d+ - /, ''));
const historical = new Set(jsonl(join(base, 'runs.jsonl')).filter(row => row.run_id !== run.run_id)
  .flatMap(row => row.passing ?? []).map(line => line.replace(/^ok \d+ - /, '')));
assert.ok(assertions.every(name => !historical.has(name)));
const typecheck = join(root, 'typecheck-2420.json'); assert.equal(JSON.parse(read(typecheck)).diagnostics, 0);
const entry = { id: 'W5-2420-automation-provider-original', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['cron/MAN/BEHAVIOR', 'always-on/MAN/BEHAVIOR', 'cron/CONF/BOUNDARY', 'always-on/CONF/BOUNDARY', 'always-on/PROJECTION/BOUNDARY'],
  source: ['src/cli/ProjectAutomationBundle.ts', 'src/session/history/ProjectSessionReadSideBundle.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, assertions,
  covered: 'Seven unchanged original selected tests execute real ProjectAutomationBundle construction/staging/publication. Exact explicit catalog and transcript-reader identities reach controlled manager/fallback factories; selected Always-On storage reaches manager and standalone apply, Cron storage reaches manager. Selected session storage supplies its catalog and a derived reader; exact catalog query arguments reach selected catalog. Original tool contribution and fallback publication assertions retained.',
  remaining: 'Controlled manager/standalone factory overrides, including deliberately unusable storage provider objects, prove option forwarding only. Does not prove native manager construction, storage create/validation, real tool I/O, scheduler/resource teardown, shared sink assembly or durable projection. Some originals use literal /tmp/virtual path labels but controlled factories perform no storage operation. Native runtime/read-side evidence2320/2340 and shared sink1510 remain separate bounded profiles. No full assembly/current closure/whole clause acceptance.',
  selection: 'automation bundle (passes its selected|selects the catalog)', selected_actual_counts: [7, 7, 0, 0],
  typecheck, focused_current_dependency_diagnostics: 0, captured_files: candidate.files.length, current_drift: [],
  report: 'reviews/automation-provider-original-2420.md', independent_review: 'W4 pending',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Original Automation Provider Forwarding 2420\n\nAUTHOR_EXECUTED_BOUNDED7/7/types0; selected original names only, not the complete original file.\n\n' + entry.covered + '\n\n' + entry.remaining
  + '\n\nAll' + candidate.files.length + ' captured files equal current at binding. Seven new distinct selected names285 to292, historical41 first reds/31 findings/38 bounded W6 groups retained. W4 receipts for nine2240/PT01 repairs independently bounded, author status preserved. Goal active; no production edit.\n');
const clausesPath = join(base, 'clauses.jsonl'); let count = 0;
for (const before of read(clausesPath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.automation_provider_2420); count++;
  row.automation_provider_2420 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausesPath, before, JSON.stringify(row));
}
assert.equal(count, entry.clauses.length);
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: entry.id, production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 292, whole_clause_pass: false }));
add(join(root, 'validation-2420.json'), JSON.stringify({ run_id: 'W5-2420-provider-validation', exit_code: 0,
  tests: 7, captured_files: candidate.files.length, current_drift: [], clause_attachments: count, type_diagnostics: 0,
  unique_selected_green_names: 292, historical_first_red_assertions: 41, findings: 31, accepted_bounded_w6_groups: 38,
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false, goal_complete: false }, null, 2) + '\n');
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ captured_files: candidate.files.length, clause_attachments: count, selected_names: 292 }));
