import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const privateRoot = join(artifacts, 'W5/private-type-boundary-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 9, pass: 9, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
for (const copy of Object.values(run.copies)) for (const file of copy.files) {
  assert.ok(readFileSync(join(copy.author, file)).equals(readFileSync(join(copy.candidate, file))), file);
}
const sourceReview = json(join(artifacts, 'W6/remediation/type-authority-source-20261025/source-review.json'));
assert.equal(sourceReview.rows.length, 5); assert.equal(sourceReview.inventory.length, 23);
assert.ok(sourceReview.rows.every(row => row.whole_facet_complete === false));
const behavior = run.copies['type-boundary-behavior'], provenance = run.copies['type-authority-source'];
assert.equal(behavior.files.length, 772); assert.equal(provenance.files.length, 27);
const currentDrift = copy => copy.files.filter(file => !existsSync(join(root, file)) || !readFileSync(join(root, file)).equals(readFileSync(join(copy.candidate, file))));
assert.deepEqual(currentDrift(behavior), []);
assert.deepEqual(currentDrift(provenance), ['src/adapters/channel/api-server/ApiServerChannel.ts']);
const maps = [
  { id: 'module-http/TYPES/required/0', disposition: 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE',
    finding: 'HttpModuleClient imports original ModuleCallRequest/ModuleResponse and validateModuleMessage;request construction,response validation and correlation remain in that boundary. Schema and protocol.ts are separate definitions. Gateway/ACP remain their own protocols.',
    remaining: 'Finite parity does not establish generated definitions,all handler/SDK mappings or released-version compatibility. Module owner review remains required.' },
  { id: 'a2a/TYPES/required/0', disposition: 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE',
    finding: 'A2AContentMapper imports original canonical model type;A2AServer imports original Gateway events and native A2AObservation facts. Seven mapper assertions execute local guards/conversions. Pinned reference comments are not executed peer/codec evidence.',
    remaining: 'Official pinned codec conformance,complete operations,remote effects and generated schema consistency remain open.' },
  { id: 'channels/TYPES/required/0', disposition: 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE_FROZEN_ADAPTER',
    finding: 'ChannelAdapter re-exports local protocol/types;Gateway attachments/key,Cron delivery,PilotConfig and SessionSearch are imported from their owners. Local delivery outcomes and registration are not external platform wire authority. Frozen ApiServer source is reviewed only as a provenance/conversion lead.',
    remaining: 'ApiServer current source adds a JSON-object guard after parsing;one changed input is explicitly outside this frozen source review and no current HTTP behavior acceptance follows. All-platform released schemas/conversions,ACK and watermark remain open.' },
  { id: 'telemetry/TYPES/required/0', disposition: 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE',
    finding: 'types.ts owns analytics.v2 and collector imports it. Sender restore casts parsed AnalyticsEventEnvelope and admits a truthy eventId;this is not runtime full-schema validation. receiver-contract is a local client contract,not independent receiver release evidence.',
    remaining: 'Receiver schema,historical version fixtures,compatibility/error policy and durable receiver dedup remain owner prerequisites. No restore migration/refusal policy invented.' },
  { id: 'public-host/TYPES/required/0', disposition: 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE',
    finding: 'publicHostPorts imports canonical model request/event/usage/errors;provider delegates request validation to the model owner. runtime adapter retains structural any mappings;wire operations/header/framing are local declarations. Public task request/event shapes are locally declared rather than imported authoritative SOP/task schemas.',
    remaining: 'The local declarations do not prove independent SOP/task authority,complete method codecs,generated consistency or supported SDK/version compatibility. Earlier lifecycle14/14 remains separate evidence.' },
].map(row => ({ ...row, whole_facet_complete: false, parent_acceptance: 0 }));
const report = 'reviews/w6-type-boundary-independent-20261025.md';
const result = { status: 'INDEPENDENT_FINITE_VALIDATION_MAPPING_AND_BOUNDED_PROVENANCE',
  reviewed_requests: ['W6-TYPE-BOUNDARY-BEHAVIOR-20261025', 'W6-TYPE-AUTHORITY-SOURCE-20261025'],
  receipt, run, source_review: { files: 27, inventory_declaration_files: 23, maps,
    author_report: 'docs/plan/nonfrontend-conformance/W6/remediation/type-authority-source-20261025.md',
    current_drift: provenance.current_drift },
  prior_reuse_search: 'Existing W5 run rows searched for exact sample/mapper assertion names;no matching named assertion receipt found.2330 history projection found and reused separately without rerun.',
  executable_assertions: 8, structural_assertions: 1, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
  + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Type Boundary Independent Review

INDEPENDENT_FINITE_VALIDATION_MAPPING_AND_BOUNDED_PROVENANCE. Original wrapper and original three fixtures frozen in W5 private space;9/9 exit0,fail/cancel/skip0. Eight executable assertions and one structural assertion remain separate.772 captured inputs equal author and current;27 source-review inputs equal author,with one explicit current ApiServer delta. Author source/receipt/log bytes and mtimes unchanged. Single serial runner,private home/tmp/output/cache,tsx cache disabled,space above10GiB. Receipt:${receipt}.

Exact-name W5 receipt search found no previous named Module finite-parity or seven mapper receipt to reuse. Existing2330 history projection3/3 already covers title/message projection and admitted retirement;2320 remaining text is historical and does not justify a duplicate behavior run.

Module executable1:AJV2020 compiles shipped draft2020 schema;13 finite control/terminal/extension positive/negative samples compare acceptance to validateModuleMessage. This is finite agreement,not complete equivalence or an independently specified expected-outcome matrix. Module structural1 checks schema identifiers/required lists,host-method enum lists against exported constants,and selected SOP text;it is not a handler/SDK/codec execution.

A2A executable7:ordered text/URL/raw/data preserve identities,positions and source values;direct messages stay messages;usage stays unavailable. Detached metadata and original frozen inputs remain unchanged. Malformed oneof,raw/data,legacy shapes,missing identities,unknown role and invalid metadata refuse. Artifact append/lastChunk remain exact independent deltas without task-terminal promotion. No resource fetched,no official pinned codec executed,no remote effect acceptance.

Five source maps independently reconciled against authority-types,actual import/declaration and conversion bodies. Module owns its envelope;A2A local guards map canonical model while native facts remain original Session ownership;Channel local Port imports Gateway/Cron/Search/Pilot types;telemetry local analytics.v2 and a truthy-eventId restore cast do not establish receiver schema;public-host canonical model imports coexist with locally declared task shapes and structural any mappings. See JSON for each exact residual. The27-file review is source evidence only,no added behavior/typecheck count.

Current ApiServer delta from frozen source adds JSON-object rejection after JSON.parse. This report retains the frozen adapter provenance only;current HTTP input/error behavior is excluded and no new HTTP/QQ work runs. The other26 source-review inputs and all772 behavior inputs equal current. No whole imported graph or current adapter acceptance inferred.

All five TYPES facets remain incomplete:independent released schemas/codecs/version compatibility,generated TS/validator/schema/handler/SDK consistency and original domain task authority remain separately owned. Earlier lifecycle/storage/registration receipts remain distinct. No new production/W6 writes,cross-chat sends,subagents,first-red reruns or unique-name/accounting reset. Original67/1096 and71 raw defects preserved. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;parent_acceptance=0.
`);
assert.equal(rows('runs.jsonl').length, 872); assert.equal(rows('coordination-requests.jsonl').length, 375);
append('runs.jsonl', [{ ...run, receipt, review_report: report }]);
append('coordination-requests.jsonl', result.reviewed_requests.map(reviewed_request => ({
  request_id: 'W5-' + reviewed_request + '-INDEPENDENT', reviewed_request, report, receipt,
  status: reviewed_request.includes('BEHAVIOR') ? 'INDEPENDENT_FINITE_VALIDATION_MAPPING_AND_STRUCTURE' : 'INDEPENDENT_BOUNDED_LOCAL_PROVENANCE',
  executable_assertions: reviewed_request.includes('BEHAVIOR') ? 8 : 0,
  structural_assertions: reviewed_request.includes('BEHAVIOR') ? 1 : 0,
  whole_clause_pass: false, all_five_type_authority_facets_complete: false })));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 type-boundary checkpoint:W6 original finite validation/mapping8 plus structure1 independently9/9,772 inputs drift0/author unchanged. Five27-file local provenance maps bounded reviewed;current ApiServer JSON-object guard delta excluded,all five TYPES facets remain incomplete. Existing2330 history3/3 reused,no duplicate run.873 runs/377 queue/71 raw defects/531 clauses;original67/1096;multiwriter required,CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
