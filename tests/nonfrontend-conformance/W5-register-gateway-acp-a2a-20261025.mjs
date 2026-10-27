import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const author = join(artifacts, 'W6/remediation/gateway-acp-a2a-ownership-20261025/PilotDeck');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifacts, 'W5/private-a2a-ownership-20261025/a2a/receipt.json'), run = json(receipt);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
const manifest = json(run.candidate);
for (const file of manifest.files) assert.ok(readFileSync(join(author, file)).equals(readFileSync(join(manifest.candidate, file))), file);
const groups = [
  { id: 'gateway', folder: 'r3940-gateway-projection-756-a', count: 2,
    selected: ['tests/nonfrontend-conformance/W6-remediation-gateway-terminal-projection.spec.ts', 'src/agent/scope/AgentHandle.ts',
      'src/gateway/SessionRouter.ts', 'src/gateway/client/InProcessGateway.ts'] },
  { id: 'acp', folder: 'r3820-acp-load-eof-740-a', count: 1,
    selected: ['tests/nonfrontend-conformance/W6-remediation-acp-load-eof.spec.ts', 'src/adapters/acp/AcpGatewayAdapter.ts',
      'src/adapters/acp/AcpStdioTransport.ts', 'src/composition/moduleAssembly.ts'] },
  { id: 'a2a', folder: 'r3940-a2a-server-append-762-a', count: 1,
    selected: ['tests/nonfrontend-conformance/W6-remediation-a2a-server-append.spec.ts'] },
].map(group => {
  const oldRoot = join(artifacts, 'W5', group.folder), old = json(join(oldRoot, 'receipt.json')), files = json(old.candidate).files;
  assert.equal(old.exit_code, 0); assert.equal(old.counts.pass, group.count);
  for (const file of group.selected) assert.ok(readFileSync(join(oldRoot, file)).equals(readFileSync(join(author, file))), file);
  for (const item of old.preserved) {
    assert.ok(readFileSync(item.original).equals(readFileSync(item.copy)));
    assert.equal(statSync(item.original).mtimeMs, item.mtime_ms);
  }
  return { ...group, receipt: join(oldRoot, 'receipt.json'), files: files.length,
    changed: files.filter(file => !existsSync(join(author, file)) || !readFileSync(join(oldRoot, file)).equals(readFileSync(join(author, file)))) };
});
const oldAcp = join(artifacts, 'W5', groups[1].folder);
const validate = text => text.slice(text.indexOf('  const target = input.port')).trim();
const newer = validate(read(join(author, 'src/composition/portAssembly.ts')))
  .replace('input.moduleId ?? input.contract', 'input.contract')
  .replace('input.instanceId ?? `${input.contract}:${randomUUID()}`', '`${input.contract}:${randomUUID()}`')
  .replace('input.instancePolicy ?? "parallel"', '"parallel"');
assert.equal(newer, validate(read(join(oldAcp, 'src/composition/portAssembly.ts'))));
const acpSource = read(join(author, 'src/adapters/acp/AcpGatewayAdapter.ts'));
const validationCall = acpSource.slice(acpSource.indexOf('    validatePortAssembly('), acpSource.indexOf('    validatePortAssembly(') + 1800);
assert.doesNotMatch(validationCall.split('});')[0], /moduleId:|instanceId:|instancePolicy:/);
const report = 'reviews/w6-gateway-acp-a2a-ownership-independent-20261025.md';
const result = { status: 'INDEPENDENT_SELECTED_OWNERSHIP_WITH_EXACT_REUSE',
  reviewed_request: 'W6-GATEWAY-ACP-A2A-OWNERSHIP-20261025', receipt, run, correspondence: groups,
  reused_assertions: { gateway: 2, acp: 1 }, new_a2a_assertions: 1, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
  + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Gateway ACP A2A Ownership Independent Review

INDEPENDENT_SELECTED_OWNERSHIP_WITH_EXACT_REUSE. Original four names matched prior exact independent receipts first. Gateway2 and ACP1 reused at their exercised paths;only A2A1 rerun because original native fact code changed. New1/1 exit0,fail/cancel/skip0,${run.source_files} frozen inputs drift0,author bytes/mtime unchanged. Receipt:${receipt}. Private single runner,tsx cache disabled,space above10GiB. Original756/740/762 author/red preservation copies and mtimes rechecked. No production or W6 edits.

Gateway old2/2:${groups[0].receipt}. Original fixtures,AgentHandle,SessionRouter and InProcessGateway are equal. Ten changed old-closure inputs are listed in JSON:parseModulesConfig,composition index/runtimePorts/portAssembly/types/domainPorts,BackgroundTaskRuntime,AgentLoopSidecarClient,AgentSessionRuntimeBundle,A2AObservation. The two selected bodies supply a controlled Session directly through AgentHandle;no factory/model/context/task/module/A2A construction executes. Original methods retain active ownership through manual failed/abort/deadline cleanup and original turn-completed finally;terminal/snapshot publication waits,exact run/outcome/errors/usage survive,and no replacement normal turn executes. This permits bounded selected-path reuse,not entire imported graph equality or physical compaction/snapshot proof.

ACP old1/1:${groups[1].receipt}. Ten original inputs differ only in portAssembly. Adapter/transport/fixture/moduleAssembly equal. Constructor validation supplies no new optional identity fields;normalizing only their nullish defaults leaves entire validation body equal,and new selected metadata helpers are unused. Original native PassThrough/Writable EOF waits held original history write then original rollback close in success/refusal variants. Exact nested error/cached completion,late-load refusal,one history/load/close,no response and0 effect submits are retained. Controlled Gateway/load owner,not real editor/model/tool/MCP or physical cleanup acceptance.

A2A old1/1:${groups[2].receipt},11 changed inputs. A2AServer adds expectedWaitId only to the inactive-wait CancelTask path;A2AObservation additionally changes shared status validation/projection/append and adds guarded wait cancellation. The selected SendMessage/artifact/shutdown body does not exercise wait cancellation,but it does call those shared native facts,so fresh original1 is required and now green. Native ProjectSessionStorage facts remain WORKING while append held;dispose waits append and independent close. Success preserves one artifact/CANCELED;precommit append refusal preserves result_unknown/no artifact. One prepare/submit/abort/close/artifact attempt,no replay,and postclose same-process native reread matches. No guarded-wait cancellation acceptance follows from this test.

No current HTTP/QQ work or broader suites executed. No physical provider cleanup,postcommit ACK-loss,independent-process/crash recovery,durable sessionClosures retention,full mechanism graph,TYPES authority,generated schema,remote effects,parent or whole-clause acceptance. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 871); assert.equal(rows('coordination-requests.jsonl').length, 374);
append('runs.jsonl', [{ ...run, receipt, review_report: report }]);
append('coordination-requests.jsonl', [{ request_id: 'W5-W6-GATEWAY-ACP-A2A-OWNERSHIP-REVIEW-20261025',
  reviewed_request: result.reviewed_request, status: result.status, report, receipt,
  new_a2a_counts: run.counts, reused_assertions: result.reused_assertions, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 ownership followup:Gateway2/ACP1 original exact selected paths reused;changed A2A native facts original1/1 rerun,779 inputs drift0/author unchanged. Earlier Cron discovery2/2 strict0/1358 and telemetry retry2/2/replacement2/2 registered;stop-before-migration contract remains open.872 runs/375 queue/71 raw defects/531 clauses;original67/1096;CR13/AO30/event gap preserved;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
