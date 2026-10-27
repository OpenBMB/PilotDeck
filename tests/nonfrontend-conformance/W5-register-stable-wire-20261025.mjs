import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const privateRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-stable-wire-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 4, pass: 4, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/adapters/channel/api-server/ApiServerChannel.ts', 'src/composition/HttpModuleClient.ts']);
for (const file of candidate.files) assert.ok(readFileSync(join(candidate.author, file)).equals(readFileSync(join(candidate.candidate, file))), file);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
const report = 'reviews/w6-stable-wire-independent-20261025.md';
const result = { status: 'INDEPENDENT_FINITE_STABLE_TELEMETRY_PUBLIC_HOST_WIRE_SUBSET', reviewed_request: 'W6-CURRENT-WIRE-COMPATIBILITY-20261025',
  receipt, run, assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Original collector1 assertion produces four analytics.v2 feature/error envelopes,exact property/session/identity mapping and two byte-equivalent decoded POST requests after503 then204;queue4->0. Original public-host3 assertions:auth/method/JSON/principal/input/scope/unavailable operation refusals before provider call,describe allowlist,selected principal/input plus207/body/allowed headers,NDJSON object once and string/Uint8Array bytes exact.',
  remaining: 'Finite private loopback controlled receiver/provider. No independent released schema,supported-version peer,full operation/input/event/handler/SDK consistency,domain authorization/business effect,durable receiver dedup,retention/query,persistence historical compatibility or crash/fsync guarantee. All five full TYPES facets remain open. Current API malformed-body/content repairs and HttpModuleClient guards excluded;no HTTP-client or API delta acceptance. API module imported by original file but all four API bodies unselected. Workspace dependencies shared/unfrozen.',
  source_match: { frozen_inputs: 801, current_delta: run.current_drift, selected_equal: ['src/telemetry/collector.ts', 'src/telemetry/sender.ts',
    'src/composition/publicHostHttpTransport.ts', 'src/composition/publicHostWire.ts',
    'tests/nonfrontend-conformance/W6-current-wire-compatibility.spec.mjs', 'tests/nonfrontend-conformance/W6-telemetry-collector-wire.spec.mjs'] },
  whole_clause_pass: false, parent_acceptance: 0 };
for (const file of result.source_match.selected_equal) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(candidate.candidate, file))), file);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Stable Wire Subset Independent Review

INDEPENDENT_FINITE_STABLE_TELEMETRY_PUBLIC_HOST_WIRE_SUBSET. Original selected4/4 exit0,fail/cancel/skip0;801 frozen inputs drift0,author sources/receipts/logs bytes+mtime unchanged. Single serial runner,private home/tmp/output/cache,tsx cache disabled,>=10GiB. Receipt:${receipt}.

${result.covered}

Selected collector/sender/publicHostHttpTransport/publicHostWire and original fixtures equal current. Only two current deltas are ApiServerChannel and HttpModuleClient. API four test bodies were excluded by Node name selection;no old8/8 total is reused as new8/8. This adds exactly four unique assertions once. Prior sender timeout/persistence repair receipts and API-content child survival result remain separate.

${result.remaining}

No production/W6/cross-chat/external writes,subagents,install,package/lock edit or goal mutation. Original67/1096 and71 raw defects retained;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 884); assert.equal(rows('coordination-requests.jsonl').length, 384);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-STABLE-WIRE-SUBSET-INDEPENDENT-20261025', reviewed_request: result.reviewed_request,
  report, receipt, status: result.status, counts: run.counts, api_assertions_excluded: 4, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 stable-wire checkpoint:W6 original collector1/public-host3 independently4/4,801 frozen inputs drift0/author unchanged;API four bodies excluded,current API/HttpModuleClient deltas unreviewed,full TYPES open.885 runs/385 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
