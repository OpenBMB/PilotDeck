import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1000);
assert.equal(rows('coordination-requests.jsonl').length, 481);
const names = ['sdk-serial-red', 'sdk-serial-fixed', 'sdk-serial-controls'];
const runs = names.map(name => ({ ...json(join(artifacts, name, 'receipt.json')), receipt: join(artifacts, name, 'receipt.json') }));
for (const [index, run] of runs.entries()) {
  assert.deepEqual(run.counts, { tests: 2, pass: index ? 2 : 0, fail: index ? 0 : 2, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, index ? 0 : 1);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, ['packages/sdk/src/client.ts']);
  for (const item of run.preserved) {
    const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms);
  }
}
assert.ok(runs[2].command.some(arg => arg.startsWith('--test-name-pattern=')));
const redFiles = json(join(runs[0].author, 'candidate-manifest.json')).files;
const fixedFiles = json(join(runs[1].author, 'candidate-manifest.json')).files;
assert.deepEqual(redFiles, fixedFiles);
const delta = fixedFiles.filter(file => !readFileSync(join(runs[0].author, file)).equals(readFileSync(join(runs[1].author, file))));
assert.deepEqual(delta, ['packages/sdk/src/client.ts']);
const controlsFiles = json(join(runs[2].author, 'candidate-manifest.json')).files;
const controlsDelta = fixedFiles.filter(file => controlsFiles.includes(file) && !readFileSync(join(runs[1].author, file)).equals(readFileSync(join(runs[2].author, file))));
assert.deepEqual(controlsDelta, []);
assert.deepEqual(controlsFiles.filter(file => !fixedFiles.includes(file)), ['tests/nonfrontend-conformance/W6-sdk-mcp-configuration-serial-controls.spec.mjs']);
assert.deepEqual(fixedFiles.filter(file => !controlsFiles.includes(file)), ['tests/nonfrontend-conformance/W6-sdk-mcp-configuration-serial.spec.mjs']);
const currentClient = read(join(root, 'packages/sdk/src/client.ts'));
const frozenClient = read(join(runs[1].author, 'packages/sdk/src/client.ts'));
const admission = '    validateOptions({ ...this.options, mcpServers: servers });\n    const snapshot = Object.fromEntries(Object.entries(servers).map(([name, server]) =>\n      [name, isHostedMcpServer(server) ? server : structuredClone(server)]));\n';
assert.equal(currentClient.replace(admission, '').replace('this.setMcpServersInternal(snapshot)', 'this.setMcpServersInternal(servers)'), frozenClient);
const diagnostics = runs[1].diagnostics.map(line => JSON.parse(line.slice(line.indexOf('{'))));
assert.equal(diagnostics.length, 2);
for (const item of diagnostics) {
  assert.equal(item.starts, 2); assert.equal(item.configurations, 2);
  assert.equal(item.ownedCloses, 2); assert.equal(item.borrowedCloses, 0); assert.equal(item.transportCloses, 1);
  assert.equal(item.originalFailurePreserved, true); assert.equal(item.successfulSuccessorListenerRetained, true);
}
const report = 'reviews/w6-sdk-mcp-configuration-serial-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_REPAIR', executions: runs, delta,
  source_files: runs.map(run => run.source_files), diagnostics,
  selected_controls: ['cold-initialization', 'queued-close'], old_controls_rerun: 0,
  finding: 'Identical native MCP fixtures independently reproduce original0/2 and repaired2/2. Held start and held acknowledgment cannot be overtaken; original first Error is retained, failed owned endpoint rolls back before successor start, successor answers406, retired endpoint refuses. Final disposal closes owned twice total, borrowed0 and transport1. Two selected new controls independently2/2: option-owned cold initialization finishes without queue self-dependency; close joins held configuration and queued call, which refuses without starting its endpoint.',
  source_review: 'Fulfilled private tail serializes same-Query execution and rollback; initialization precedes reservation because initialization applies option-owned servers through the same queue. Existing close seals admission and joins all admitted configuration tasks. Same red/green fixture bytes; sole production delta client.ts. Controls replace the main fixture with the control fixture and retain identical common frozen inputs.',
  current_drift: { file: 'packages/sdk/src/client.ts', reason: 'Current source adds synchronous validation and a caller-input snapshot before admission; removing exactly that snapshot delta yields the reviewed frozen client. No current-source acceptance is inferred.' },
  limits: 'Local native endpoints with injected Gateway transport. No remote Gateway rollback, cross-Query lock, mutable-descriptor isolation, arbitrary callback self-wait resolution, hostile cleanup recovery or full lifecycle acceptance. Normal disposal concurrency remains its existing contract. Author15/15 controls and strict0/311 are provenance only;13 old controls and typecheck were not independently rerun.36/36/36 captured inputs include unexecuted older tests; captured input counts are not execution counts. Original reds and fixture failures retained;parent acceptance0;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Independent SDK MCP Configuration Serial Review\n\n' + [result.status, result.finding, result.source_review,
  'Current client.ts differs only by subsequent synchronous validation/input snapshot;this review accepts the exact dispatched frozen candidate only.',
  result.limits, '1003 runs/482 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production edits,cross-chat send,build/install or external provider effects.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const additions = name === 'runs.jsonl' ? runs.map(run => ({ ...run, review_report: report })) : [{
    request_id: 'W5-W6-SDK-MCP-CONFIGURATION-SERIAL-INDEPENDENT-20261025', status: result.status, report,
    source_request: 'W6-SDK-MCP-CONFIGURATION-SERIAL-20261025', original: '0/2', repaired: '2/2', new_controls: '2/2',
    old_controls_rerun: 0, current_client_differs: true, whole_clause_pass: false, cross_chat_message_sent: false }];
  replace(file, last, last + '\n' + additions.map(JSON.stringify).join('\n'));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 SDK same-Query MCP configuration serial repair independently0/2->2/2;new cold/queued-close controls2/2,13 old controls not rerun. Exact frozen evidence only:current client adds input snapshot.1003 runs/482 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1003, coordination: 482, files: result.source_files,
  preserved_entries: runs.reduce((sum, run) => sum + run.preserved.length, 0), old_controls_rerun: 0, current_client_differs: true }));
