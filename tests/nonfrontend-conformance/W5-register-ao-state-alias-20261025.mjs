import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-state-alias-queue-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const receipt = join(root, 'receipt.json'), run = json(receipt), types = json(join(root, 'focused-types-3810.json'));
assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0); assert.equal(types.diagnostics, 0);
const files = json(run.candidate).files;
const drift = files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(drift, []);
const measured = JSON.parse(read(run.artifact).split('\n').find(line => line.startsWith('# {"samePhysicalStateFile":')).slice(2));
assert.deepEqual(measured.order, ['original-read', 'alias-commit', 'original-commit']);
const report = 'reviews/ao-state-alias-queue-20261025.md';
const evidence = { status: 'AUTHOR_EXECUTED_BOUNDED_AO_LEXICAL_ALIAS_LOST_UPDATE_CHARACTERIZATION', receipt, run, types,
  captured_inputs: files.length, current_drift_at_registration: drift, measured,
  covered: 'Native resolveAlwaysOnPaths receives one absolute project and real/symlink pilotHome. Project IDs match,lexical state paths differ,and realpath proves one physical file. Hold original read at count4;alias markFireStarted acknowledges count5/alias-start before release. Original then acknowledges count5/original-start,overwriting alias run. Cold alias read sees count5;explicit successor reaches6 and both paths agree. Both original native writes complete.',
  interpretation: 'stateMutationTails keys resolve(stateFile),not realpath. Existing AO31 same-lexical-path queue and Cron canonical-root exclusion remain valid within their scopes. This supplies the alias ordering explicitly excluded from prior state queue reports. No automatic new canonical defect or repair:owner must decide canonical AO home/path admission and supported state-writer topology. User multiwriter expectedRevision requirement is specifically mandatory for Cron and remains separately evidenced.',
  limits: 'Author1/1 strict0/209;exact candidate pending W4. Same-process two native stores with symlink-home alias and held native read,not Scheduler/Gateway admission,independent-process budget proof,physical crash,arbitrary symlink replacement or network filesystem. No production edits,new wire policy or whole persistence/lifecycle acceptance. Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1099);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 543);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO State Alias Queue\n\n' + [evidence.covered, evidence.interpretation, evidence.limits,
  '1100 runs/544 coordination/73 raw defects/531 subrequirements;goal ACTIVE.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report, classification: evidence.status });
append('coordination-requests.jsonl', { request_id: 'W5-AO-STATE-ALIAS-20261025', status: evidence.status, report,
  independent_review: 'PENDING_W4', owner_disposition: 'AO_CANONICAL_HOME_PATH_AND_STATE_WRITER_TOPOLOGY_POLICY_OPEN',
  whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/PERSIST/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/CODE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.ao_state_alias_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
append('changes.jsonl', { id: 'W5-AO-STATE-ALIAS-20261025', report, production: [], runs: 1100, coordination: 544, linked, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO native real/symlink-home alias lost-update characterization1/1 strict0/209:two starts acknowledged,count4->5,cold overwritten run;canonical-path policy open.1100 runs/544 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1100, coordination: 544, linked, inputs: files.length }));
