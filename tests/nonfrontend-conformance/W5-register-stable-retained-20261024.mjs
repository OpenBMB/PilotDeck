import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = path => readFileSync(path, 'utf8');
const prior = JSON.parse(read(join(base, 'reviews/w6-defect-review-1209.json')));
const candidate = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-review-5000/defect-review-1209-candidate';
const authorPath = join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/retained-defect-correspondence-20261024.json');
const author = JSON.parse(read(authorPath)), ids = ['W6-SDK-03', 'W6-SDK-04', 'W6-CH-02'];
const log = read(prior.runner.node.log);
assert.equal(prior.runner.node.exit, 0); assert.equal(prior.runner.node.pass, 35);
const comparisons = [], rows = [];
for (const id of ids) {
  const row = author.rows.find(row => row.id === id), independent = prior.rows.find(row => row.id === id);
  assert.ok(row && independent); assert.equal(independent.coverage, 'W5_BOUNDED_EXACT_REVIEW');
  for (const source of row.selected_source_correspondence) {
    assert.ok(readFileSync(join(cwd, source.file)).equals(readFileSync(source.frozen)));
    assert.ok(readFileSync(join(cwd, source.file)).equals(readFileSync(join(candidate, source.file))));
    comparisons.push({ id, file: source.file, author_frozen: source.frozen, independent_candidate: join(candidate, source.file), current_equal_both: true });
  }
  assert.ok(readFileSync(join(cwd, row.fixture.file)).equals(readFileSync(join(candidate, row.fixture.file))));
  for (const name of independent.private_assertions) assert.ok(log.split('\n').some(line => /^ok \d+ - /.test(line) && line.endsWith(name)));
  rows.push({ id, exact_named_assertions: independent.private_assertions, fixture: row.fixture.file,
    fixture_current_equals_independent: true, reused_runner: prior.runner.node, coverage: independent.coverage });
}
const report = 'reviews/w6-stable-renderer-permission-reuse-20261024.md';
const record = { id: 'W5-W6-STABLE-RENDERER-PERMISSION-REUSE-20261024',
  status: 'INDEPENDENT_BOUNDED_SOURCE_AND_EXACT_RECEIPT_REUSE', author_report: authorPath,
  independent_report: 'reviews/w6-defect-review-1209.json', candidate, comparisons, rows,
  semantic_observations: [
    'SDK03: factory catches original start failure, invokes close to unsubscribe the acquired watcher and rethrows original error; cleanup failure aggregates with original cause. Test checks exact Error and empty watch set before its own finally.',
    'SDK04: refresh resumes from awaited successful claim after local close; closed branch awaits Gateway release with exact original request/lease and returns before render/renewal/active insertion. Test holds claim across close and asserts exact release arguments.',
    'CH02: unique monotonically allocated answerToken is the generation,avoiding reuse after clear. Old awaited completion fails generation comparison and its finally cannot delete a newer in-flight marker. Test holds old/current decisions around one completed middle decision; old result remains undefined,current remains processing and only three original decisions occur.',
  ],
  new_behavior_runs: 0, new_behavior_assertions: 0,
  limits: 'Selected source/fixture equality refresh only; old1209 named behavior retains its original private built-output execution. Fixtures import candidate dist; no current dist/build/whole dependency equality is claimed. Controlled dialogs/permission gateway only,no deployed renderer/IM effect or broader schedule acceptance.',
  original_reds_preserved: true, production_writes: 0, w6_writes: 0, cross_chat_message_sent: false,
  parent_acceptance: 0, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, report), `# Stable Renderer And Permission Evidence Reuse

INDEPENDENT_BOUNDED_SOURCE_AND_EXACT_RECEIPT_REUSE for W6-SDK-03/04 and W6-CH-02. Current production files and original fixtures equal the selected author repair03 inputs and W5 private1209 execution candidate. Existing private35/35 raw log contains the three exact named passes;no new behavior run or group is counted. Source and test bodies were read independently in this continuation,not inferred from equality alone.

SDK03 startup rollback:factory catches failed start,closes the renderer and rethrows the original reason. With acquired watcher and failing first list,the original test asserts exact Error identity and watch set empty before test cleanup. Cleanup refusal produces AggregateError with original cause in source;that additional branch was not executed by this named assertion. SDK04 late claim:close marks closed/unsubscribes;when awaited claim succeeds,the closed branch awaits exact Gateway release and returns before render/renewal or active-map insertion. Original test holds claim across close and verifies the precise lease release and no render. No general callback/provider drain is inferred from local close.

CH02 generation reuse:answerWithState uses nextAnswerToken++ as the generation and checks it after permissionDecide. Clearing a held older decision and completing an intervening newer decision cannot make an old generation equal the current unique token. Old completion returns undefined;finally cannot remove current inFlight while its marker exists. The original test verifies exactly this three-generation schedule and3 original Gateway decisions,including the current processing response after old completion. Other completion/refusal schedules and actual platform delivery retain their existing separate bounds.

Original tests import private candidate built outputs. This successor checks selected source/fixture equality and reuses the exact1209 independent execution within its existing build/provenance limits;it does not claim current dist or full dependency closure equality,and performs no rebuild or old-green rerun. Original author failures remain. W6 owner status is not edited. No production/W6/cross-chat writes,parent acceptance0,whole_clause_pass=false,Windows USER_EXCLUDED_NOT_TESTED.
`);
add(join(base, 'reviews/w6-stable-renderer-permission-reuse-20261024.json'), JSON.stringify(record, null, 2));
const queuePath = join(base, 'coordination-requests.jsonl'), last = read(queuePath).trimEnd().split('\n').at(-1);
replace(queuePath, last, last + '\n' + JSON.stringify({ request_id: record.id, status: record.status, report,
  findings: ids, behavior_runs: 0, new_behavior_assertions: 0, reused_exact_independent: '1209',
  cross_chat_message_sent: false, whole_clause_pass: false }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
console.log(JSON.stringify({ ids, selected_source_pairs: comparisons.length, new_behavior_runs: 0 }));
