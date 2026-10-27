import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8');
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const report = 'reviews/native-manifest-current-20261025.md';
const attempts = ['', '-b', '-c', '-d'].map((suffix, index) => {
  const receipt = join(artifacts, 'native-manifest-values-20261025' + suffix, 'receipt.json');
  const run = JSON.parse(read(receipt));
  assert.equal(run.exit_code, index === 3 ? 0 : 1); assert.deepEqual(run.drift, []);
  assert.deepEqual(run.counts, { tests: 1, pass: index === 3 ? 1 : 0, fail: index === 3 ? 0 : 1, cancelled: 0, skipped: 0 });
  assert.equal(run.focused_types.diagnostics, 0); assert.equal(run.focused_types.sources, 1390);
  assert.ok(run.free_bytes_before >= 10 * 1024 ** 3);
  const log = read(run.artifact);
  if (index < 3) { assert.match(log, /ERR_MODULE_NOT_FOUND/); assert.match(log, /knowledgeCoreOperations\.mjs/); }
  else { assert.match(log, /"fourClassControlLinks":18,"firstFourMissingLinks":0/); }
  return { ...run, receipt, review_report: report,
    classification: index === 3 ? 'BOUNDED_CURRENT_NATIVE_MANIFEST_VALUES' : 'SETUP_CAPTURE_MISSING_RUNTIME_MJS_NO_ASSERTION_ENTERED' };
});
const final = attempts[3], candidate = JSON.parse(read(final.candidate));
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(final.cwd, file))), file);
assert.equal(final.source_files, 831);
const firstFiles = JSON.parse(read(attempts[0].candidate)).files;
const added = candidate.files.filter(file => !firstFiles.includes(file));
assert.equal(added.length, 3);
const data = { status: 'BOUNDED_CURRENT_NATIVE_MANIFEST_VALUES', attempts,
  four_class_public_control_links: 18, missing_control_declarations: 0,
  prior_gap_preserved: 'reviews/native-manifest-values-3430.md',
  earlier_authorized_repair: 'reviews/authorized-repairs-3490.md', runtime_capture_added: added,
  managers_started: false, no_new_production_fix: true,
  production_writes: 0, w6_writes: 0, independent_author_repair_acceptance: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(name, value) {
  const path = join(base, name); assert.equal(existsSync(path), false);
  patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(path, before, after) {
  patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n'
    + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, values) {
  const path = join(base, name), last = read(path).trimEnd().split('\n').at(-1);
  replace(path, last, last + '\n' + values.map(JSON.stringify).join('\n'));
}
add('reviews/native-manifest-current-20261025.json', JSON.stringify(data, null, 2));
add(report, `# W5 Current Native Automation Manifest Values

BOUNDED_CURRENT_NATIVE_MANIFEST_VALUES. Current actual CronRuntime,CronManager,AlwaysOnRuntime,AlwaysOnManager constructors expose18/18 public control methods with0 missing declaration links. Original TypeScript Port AST determines method names. Fresh private final-d1/1 exit0,831 captured files drift0,sole-root strict0 diagnostics/1390 sources. Receipt:${final.receipt}. All six constructed runtime/manager objects stop in finally;managers are not started and no scheduler/model/channel execution is admitted.

Each original owner record retains host-structural-1,single instance policy,exact owner,frozen record/method array,and borrowed dependencies with original injecting-owner wording in matching scope. Runtime project scopes canonicalize child/..;separate manager objects have distinct operation IDs. Manager state/entities remain empty with tracking incomplete. These checks prove selected native declaration values and existing control implementations,not complete entity inventory,pre-factory graph/rollback,Port wire version negotiation,full module activation or query durability.

This is a successor to historical3280 static inventory and3420/3430 native known-gap evidence. Their six omitted Cron declarations remain preserved facts about their frozen source. Earlier authorized3490 repair already added those methods and3470 asserted the repaired values;current test extends that to actual six-object scope/freeze/dependency characterization after newer source drift. No new production repair and no independent acceptance of W5's own earlier repair. W4-R45 accepted original known-gap evidence only and explicitly excluded current repaired source. Current findings cannot rewrite that historical review into repair acceptance.

Initial-a,successor-b and-c retain setup failure receipts:each0/1 exit1 before the named assertion entered,missing knowledgeCoreOperations.mjs. Type-only graph initially omitted runtime JS even with allowJs because a declaration surrogate satisfies resolution. In-c the added literal-import supplement incorrectly escaped its extension matcher and still omitted the file. Final-d fixes only that capture matcher and includes the3 runtime JS/MJS inputs:${added.join(', ')}. Original test behavior unchanged across attempts;all4 captures strict0/1390,drift0 and pre-free>=10GiB. These are harness failures,not three product counterexamples or invented green runs.

Bindings:cron/MAN/INVENTORY,always-on/MAN/INVENTORY,cron/CALL/BOUNDARY,always-on/CALL/BOUNDARY. No new claim for omitted generic getTools/bind/debug methods;they remain distinct contract surfaces. CR13 current cleanup0/2,AO event gap,AO30 owner decision,physical profiles and all other original residuals remain. Windows USER_EXCLUDED_NOT_TESTED;no production/W6/cross-chat writes;whole_clause_pass=false;goal ACTIVE.

863 runs/363 coordination rows/71 raw defects/531 clauses;original67 findings/1096 accounting unchanged. No local-exhaustion or whole-goal completion claim.
`);
assert.equal(rows('runs.jsonl').length, 859); assert.equal(rows('coordination-requests.jsonl').length, 362);
append('runs.jsonl', attempts);
append('coordination-requests.jsonl', [{ request_id: 'W5-NATIVE-MANIFEST-CURRENT-20261025', report,
  receipt: final.receipt, status: data.status, public_control_links: 18, missing_declarations: 0,
  independent_author_repair_acceptance: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 manifest checkpoint:current native4-class18 control links/0 omissions,scope/freeze/borrowed-owner checks1/1 final-d,831 inputs drift0,strict0/1390. a/b/c missing-runtime capture failures retained;old6-gap characterization and earlier3490 repair remain distinct,no self-independent acceptance.863 runs/363 queue/71 raw defects/531 clauses;original67/1096;AO query schema2/2,session projection2/2,current watcher1/1 registered;CR13current0/2 retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
