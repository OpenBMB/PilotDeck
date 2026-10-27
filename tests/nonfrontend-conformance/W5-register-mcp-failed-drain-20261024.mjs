import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/mcp-registry-failed-drain-20261024';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json')));
assert.equal(receipt.exit_code, 0); assert.equal(receipt.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(receipt.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(receipt.focused_types.diagnostics, 0);
const manifest = JSON.parse(read(receipt.candidate));
for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))), file);
const report = 'reviews/w6-mcp-registry-failed-drain-20261024.md';
const result = { id: 'W5-W6-MCP-REGISTRY-FAILED-DRAIN-20261024',
  status: 'INDEPENDENT_BOUNDED_CURRENT_DEPENDENCY_DELTA', findings: ['W6-CLI-05', 'W6-CLI-06', 'W6-CLI-07'],
  report, receipt: join(root, 'receipt.json'), run: receipt,
  production: 'src/mcp/runtime/SessionMcpRuntimeRegistry.ts',
  test: 'tests/nonfrontend-conformance/W5-mcp-registry-failed-drain-20261024.spec.ts',
  proven: 'Error/undefined exact stop rejection retained;global disposal waits held successful sibling,removes only sibling and keeps failed entry1/state draining. Repeated registry disposal is same rejected Promise;registration disposal retains original rejection;both original stops execute once. New registrations refuse before and after failure.',
  limits: 'Controlled in-memory runtime.stop and no actual MCP child/process/network resource. Failed entry deliberately retained without retry or successful-release claim. Registry dependency delta only;does not rerun or accept full assembly closure or other owner clauses.',
  reused_originals: 'reviews/w6-stable-mcp-reuse-20261024.json',
  production_writes: 0, w6_writes: 0, cross_chat_message_sent: false, original_reds_preserved: true,
  parent_acceptance: 0, whole_clause_pass: false, original_issue_denominator: 67, original_accounting_denominator: 1096 };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/w6-mcp-registry-failed-drain-20261024.json'), JSON.stringify(result, null, 2));
add(join(base, report), `# Current MCP Registry Failure State

One new independent W5 assertion1/1 exit0/fail0/cancel0/skip0 at ${result.receipt}. Frozen9 local inputs drift0,sole-root strict0 diagnostics/202 sources. No production or W6 file edits. Original67/1096 and all original reds preserved;whole_clause_pass=false,parent acceptance0.

This executes only the dependency delta identified in w6-stable-mcp-reuse-20261024:current SessionMcpRuntimeRegistry marks disposed only after successful all-settled cleanup. Existing five original assembly assertions and1209 private35/35 were reused separately,not repeated. Original registry unit controls cover successful drain,not failed disposal state.

Both Error and undefined stop refusal variants preserve the exact original reason. First registration.dispose fails while both entries remain. Global registry.dispose waits a held successful sibling,refuses new registration while draining and returns the same Promise to concurrent/duplicate callers. After releasing that sibling,the registry rejects by the original failed stop,removes only the successful sibling and remains draining with size1. Repeated registry and failed-registration disposal retain that original rejection;failed and successful runtime.stop each run exactly once. Late registration still refuses. The assertion uses an explicit rejection boolean,so undefined rejection cannot be mistaken for success.

Runtime.stop is controlled local behavior. The failed entry intentionally remains owned;no repair retry or physical cleanup success is inferred. No actual MCP subprocess,network,Session admission authority or current full assembly execution. The selected source delta now has direct behavior evidence,while the larger assembly keeps the exact old fixture/closure limitations from the reuse report. Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), [{ ...receipt, receipt: result.receipt, review_report: report,
  classification: result.status }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: result.id, report, receipt: result.receipt,
  status: result.status, request: 'Consume current registry failed-drain suffix alongside original five MCP assembly passes;no whole closure or physical release acceptance.',
  cross_chat_message_sent: false, whole_clause_pass: false }]);
const priorPath = join(base, 'reviews/w6-stable-mcp-reuse-20261024.json');
const priorText = read(priorPath).trimEnd(), prior = JSON.parse(priorText);
prior.current_registry_delta_successor = { report, receipt: result.receipt, counts: '1/1 exit0',
  types: receipt.focused_types, whole_clause_pass: false };
replace(priorPath, priorText, JSON.stringify(prior, null, 2));
const checkpoint = '2026-10-24 MCP dependency-delta checkpoint:current registry Error/undefined failed-stop retention and successful-sibling drain1/1,9 frozen inputs drift0 strict0/202;state draining,size1,same rejected disposal,each stop once. Original five assembly passes reused separately. Cron global input2/2 strict0/1358 and initial fixture0/2 retained.837 runs/343 queue/71 raw defects/531 clauses;original67/1096 unchanged;no production/W6 writes;AO30 contract pending;W4 exact repair review pending;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
