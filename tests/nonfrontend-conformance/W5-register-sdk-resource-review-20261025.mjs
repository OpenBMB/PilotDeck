import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1007); assert.equal(rows('coordination-requests.jsonl').length, 486);
const runs = ['sdk-resource-red', 'sdk-resource-fixed', 'sdk-resource-controls'].map(name => ({
  ...json(join(artifacts, name, 'receipt.json')), receipt: join(artifacts, name, 'receipt.json') }));
for (const [index, run] of runs.entries()) {
  assert.deepEqual(run.counts, { tests: index === 2 ? 2 : 3, pass: index === 0 ? 0 : index === 1 ? 3 : 2,
    fail: index === 0 ? 3 : 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, index ? 0 : 1); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, index ? [] : ['packages/sdk/src/client.ts']);
  for (const item of run.preserved) {
    const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms);
  }
}
const manifests = runs.map(run => json(join(run.author, 'candidate-manifest.json')).files);
assert.deepEqual(manifests[0], manifests[1]);
const delta = manifests[1].filter(file => !readFileSync(join(runs[0].author, file)).equals(readFileSync(join(runs[1].author, file))));
assert.deepEqual(delta, ['packages/sdk/src/client.ts']);
const commonControlsDelta = manifests[1].filter(file => manifests[2].includes(file) && !readFileSync(join(runs[1].author, file)).equals(readFileSync(join(runs[2].author, file))));
assert.deepEqual(commonControlsDelta, []);
const predecessor = json(join(artifacts, 'sdk-snapshot-fixed/receipt.json')).author;
assert.ok(readFileSync(join(predecessor, 'packages/sdk/src/client.ts')).equals(readFileSync(join(runs[0].author, 'packages/sdk/src/client.ts'))));
const diagnostics = runs[1].diagnostics.map(line => JSON.parse(line.slice(line.indexOf('{'))));
assert.deepEqual(diagnostics.map(item => item.phase), ['identity-snapshot', 'strict-snapshot', 'closed-admission']);
assert.deepEqual(diagnostics.map(item => [item.starts, item.closes, item.requests, item.transportCloses]), [[1, 0, 1, 1], [1, 1, 1, 1], [0, 0, 0, 1]]);
const report = 'reviews/w6-sdk-resource-mcp-admission-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_ADMISSION_REPAIR', executions: runs, delta, diagnostics,
  captured_inputs: manifests.map(files => files.length), predecessor_client_equal: true, common_controls_delta: commonControlsDelta,
  finding: 'Corrected identical resource-client fixture independently0/3->3/3. Held native hosted start cannot change admitted explicit session/project,strict flag or nested stdio descriptor. Success retains original target/data and endpoint answers406;strict refusal remains validation_error and closes newly-started original once despite caller strict=false. Already-closed client rejects transport_error before native start,request or rollback. Two selected unchanged Query input-snapshot controls independently2/2 verify extracted helper linkage;17 other controls not rerun. Fixed/control captured inputs current-equal at execution.',
  source_review: 'assertOpen and validation precede endpoint acquisition. Snapshot captures explicit scope,default project fallback,strict and cloned ordinary descriptors while retaining hosted identity. Query uses identical extracted helper. Default-project fallback is source-reviewed,not exercised by these explicit-project fixtures. Sole corrected red/green production delta client.ts;red client equals prior Query snapshot-fixed candidate.',
  fixture_history: 'Initial resource red/fixed0/3 lacked required transport.stream and are setup failures. Preserved and excluded;no independent rerun. Corrected fixture2 uses preserved original pre-resource client and identical final test bytes for valid product comparison.',
  limits: 'Admission scope only. Successful resource close closes transport but leaves hosted native endpoint open(closes0);fixture finally explicitly releases it. No successful endpoint lifetime ownership,active-close drain,configuration queue,concurrent rollback/borrowed policy,non-strict failure cleanup or remote compensation accepted. Hosted internals/getters/proxies/all schemas/cross-Query/remote effects/crash and full lifecycle/type authority remain open. Author19/19 and strict0/311 are provenance only. Original reds preserved;no canonical-defect or parent acceptance. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Independent SDK Resource MCP Admission Review\n\n' + [result.status, result.finding, result.source_review,
  result.fixture_history, result.limits,
  '1010 runs/487 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production/other-owner edit,build/install,cross-chat send or external effects.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const additions = name === 'runs.jsonl' ? runs.map(run => ({ ...run, review_report: report })) : [{
    request_id: 'W5-W6-SDK-RESOURCE-MCP-ADMISSION-INDEPENDENT-20261025', status: result.status, report,
    corrected_original: '0/3', corrected_repaired: '3/3', selected_query_linkage: '2/2', other_controls_rerun: 0,
    full_resource_lifecycle_accepted: false, whole_clause_pass: false, cross_chat_message_sent: false }];
  replace(file, last, last + '\n' + additions.map(JSON.stringify).join('\n'));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 resource MCP admission corrected fixture independently0/3->3/3;Query helper linkage2/2,current captured inputs equal. Initial setup failures excluded;successful hosted lifetime/active-close drain remain open.1010 runs/487 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1010, coordination: 487, files: result.captured_inputs,
  preserved_entries: runs.reduce((sum, run) => sum + run.preserved.length, 0), other_controls_rerun: 0 }));
