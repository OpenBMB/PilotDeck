import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const privateRoot = join(artifacts, 'W5/private-a2a-official-codec-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 4, pass: 4, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/composition/HttpModuleClient.ts']);
for (const file of candidate.files) assert.ok(readFileSync(join(candidate.author, file)).equals(readFileSync(join(candidate.candidate, file))), file);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
for (const [from, to] of [['index.mjs', 'index.mjs'], ['package.json', 'package.json']]) {
  assert.ok(readFileSync(join(candidate.author, '..', 'reference-sdk', from)).equals(readFileSync(join(candidate.reference_sdk, to))));
}
const oldRoot = join(artifacts, 'W6/remediation/a2a-official-codec-20261025');
assert.match(read(join(oldRoot, 'a2a-official-codec-20261025.log')), /ERR_MODULE_NOT_FOUND.*Cannot find package 'jose'/);
const report = 'reviews/w6-a2a-official-codec-independent-20261025.md';
const result = { status: 'INDEPENDENT_FINITE_OFFICIAL_CODEC_TO_LOCAL_MAPPING',
  reviewed_request: 'W6-A2A-OFFICIAL-CODEC-20261025', receipt, run,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  source_match: { frozen_files: 768, current_delta: run.current_drift,
    selected_equal: ['tests/nonfrontend-conformance/W6-a2a-official-codec.spec.mjs', 'src/adapters/a2a/A2AContentMapper.ts'],
    delta_scope: 'HttpModuleClient adds final boolean and payload object checks in validateResponseSemantics;not imported/executed by mapper fixture. No current HTTP review follows.' },
  covered: 'Actual copied SDK1.3.0 Message/TaskArtifactUpdateEvent/Task fromJSON-toJSON with original local mapper:exact IDs,ordered text/url/raw/data and detached source values;optional user IDs and four append/lastChunk combinations retain defaults;status-message/history/artifact snapshots remain supported without receipt promotion. Local guard rejects raw malformed oneof,numeric text,missing identity and codec UNRECOGNIZED role. Codec alone discards conflict/coerces numeric text,so normalization is not validation.',
  remaining: 'Finite copied installed SDK entry+metadata,not source-comment spec/codec commit correspondence,all operations/supported versions,official network peer,full task lifecycle,remote effects,generated schema/TS/handler/SDK consistency or full TYPES acceptance. Shared workspace node_modules/jose6.2.13 are unfrozen;no JWT/signature operation. SDK distribution correspondence is local byte equality,not independent publisher provenance.',
  whole_clause_pass: false, parent_acceptance: 0, all_five_type_authority_facets_complete: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 A2A Official Codec Independent Review

INDEPENDENT_FINITE_OFFICIAL_CODEC_TO_LOCAL_MAPPING. Original four assertions independently4/4 exit0,fail/cancel/skip0;768 frozen repository inputs and two copied reference SDK inputs drift0. Original author entry/metadata agree with saved existing installation,SDK package name/version @a2a-js/sdk1.3.0. Author and predecessor logs/receipts/sources byte+mtime unchanged. Single serial runner,private home/tmp/output/cache,tsx disabled cache,>=10GiB. Receipt:${receipt}.

${result.covered}

The previous seven local mapper tests and five source maps did not execute official codecs;these four assertions fill that specific gap once. Four names may support two author TYPES facets but are not counted twice. Predecessor0/1 failed module loading on absent jose before all four assertions;it remains a dependency capture failure,not a product protocol defect. No predecessor rerun.

Actual copied entry uses fromJSON String conversions and oneof precedence;toJSON omits empty/default identity/false flags. Exact fixture tests distinguish those behaviors from raw-wire validation. Task codec test exercises content projection for a completed snapshot,not native task terminal ownership or a separate state transition. No resource URL/file read.

${result.remaining}

Current source differs only in HttpModuleClient final/payload validation,which is outside the fixture's A2A mapper runtime path. Selected mapper and fixture equal current;no whole imported-graph or current HTTP claim. This supersedes only the unexecuted-codec part of earlier residuals. Five full TYPES facets and original owner/version/authority limits stay open. No production/W6/cross-chat/external writes,subagents,install,package/lock edit,goal mutation or synthetic pass. Original67/1096 and71 raw defects retained;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 879); assert.equal(rows('coordination-requests.jsonl').length, 381);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-A2A-OFFICIAL-CODEC-INDEPENDENT-20261025',
  reviewed_request: result.reviewed_request, status: result.status, report, receipt, counts: run.counts,
  whole_clause_pass: false, all_five_type_authority_facets_complete: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 official-codec checkpoint:W6 original SDK1.3.0 codec/local mapper4/4 independently green,768 repository+2 reference inputs drift0/author unchanged;codec coercion distinct from raw guard,shared jose and pinned commit/full TYPES limits retained. Current HttpModuleClient delta excluded. Prior actual AO2/2,Cron1/1 separately registered.880 runs/382 queue/71 raw defects/531 clauses;original67/1096;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
