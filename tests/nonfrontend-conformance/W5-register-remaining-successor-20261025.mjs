import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const ts = createRequire(import.meta.url)('typescript');
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const equal = (file, frozen) => ({ file, frozen, current_equal: readFileSync(join(root, file)).equals(readFileSync(frozen)) });
const method = (file, name) => {
  const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = node => {
    if (ts.isMethodDeclaration(node) && node.name?.getText(source) === name) found.push(node.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source); assert.equal(found.length, 1, `${file}:${name}`); return found[0];
};

const r46 = rows('reviews/w4-authorized-repairs-3640.jsonl')[0];
const selected = r46.captures.filter(item => ['R46-3480', 'R46-independent', 'R46-713-originals'].includes(item.id));
assert.deepEqual(selected.map(item => item.counts.pass), [3, 1, 2]);
const consumer = rows('reviews/w6-fallback-cleanup-3550.jsonl')[0];
assert.equal(consumer.capture.counts.pass, 7);
const consumerSnapshot = join(artifacts, 'W5/r3520-fallback-713-a');
const commandSnapshot = join(artifacts, 'W4/remediation/R60-CR20-23-AO25-20251025/candidate');
const aoComparisons = [
  equal('src/cli/ProjectAutomationBundle.ts', join(consumerSnapshot, 'src/cli/ProjectAutomationBundle.ts')),
  equal('tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts', join(consumerSnapshot, 'tests/nonfrontend-conformance/W5-standalone-apply-drain-3320.spec.ts')),
  equal('src/always-on/runtime/createApplyHandler.ts', join(commandSnapshot, 'src/always-on/runtime/createApplyHandler.ts')),
];
assert.ok(aoComparisons.every(item => item.current_equal));
const commandReceipt = json(join(artifacts, 'W4/remediation/R60-CR20-23-AO25-20251025/receipt.json'));
assert.equal(commandReceipt.counts.pass, 12); assert.equal(commandReceipt.exit_code, 0);

const pluginFile = 'src/extension/plugins/runtime/PluginRuntime.ts';
const pluginSnapshot = join(artifacts, 'W5/r3300-plugin-refresh-admission-4290-a', pluginFile);
const pluginComparisons = ['dispose', 'acquireSessionContributions', 'acquireCommandCatalog', 'acquireContributionSnapshot'].map(name => ({
  file: pluginFile, name, frozen: pluginSnapshot, current_method_equal: method(join(root, pluginFile), name) === method(pluginSnapshot, name),
}));
assert.ok(pluginComparisons.every(item => item.current_method_equal));
const pluginReceipt = json(join(artifacts, 'W5/r3300-plugin-refresh-admission-4290-a/receipt.json'));
assert.equal(pluginReceipt.counts.fail, 1); assert.equal(pluginReceipt.exit_code, 1);

const taskPort = 'src/task/runtime/BackgroundTaskPort.ts';
const portSource = ts.createSourceFile(taskPort, read(join(root, taskPort)), ts.ScriptTarget.Latest, true);
const aliases = portSource.statements.filter(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'BackgroundTaskPort');
assert.equal(aliases.length, 1); assert.ok(ts.isTypeLiteralNode(aliases[0].type));
const taskMethods = aliases[0].type.members.map(node => node.name.getText(portSource));
assert.deepEqual(taskMethods, ['start', 'list', 'get', 'getOutput', 'wait', 'stop']);
const taskReuse = rows('reviews/domain-exact-reuse-1650.jsonl').find(row => row.subrequirement_id === 'task/A2A/BEHAVIOR');
assert.ok(taskReuse); assert.equal(taskReuse.selected_evidence.length, 3);
const taskComparisons = taskReuse.selected_evidence.flatMap(item => item.source_comparisons.map(entry => equal(entry.file, entry.captured)));

const report = 'reviews/remaining-successor-20261025.md';
const result = {
  status: 'SOURCE_AND_EXISTING_RECEIPT_SUCCESSOR_RECONCILIATION',
  supersedes_current_index_only: 'reviews/remaining-disposition-summary-3720.json',
  cron: {
    status: 'USER_MULTIWRITER_REQUIRED_BOUNDED_CAS_EVIDENCE_RETAINED',
    requirement: 'Multiple independent Gateway/process writers share pilotHome/project;expectedRevision must prevent cross-process overwrite.',
    evidence: ['reviews/cron-writer-current-requirement-20261025.json', 'reviews/cron-manager-process-cas-20261025.json'],
    remaining: 'Started Manager project-scoped CAS supplements independently reviewed lower-layer R57/R58/R59. Full Gateway startup/business-run recovery and platform/filesystem profiles remain bounded;no pending topology decision or single-writer exemption.',
  },
  ao22: {
    status: 'INDEPENDENTLY_VERIFIED_BOUNDED_PROVIDER_AND_CONSUMER_HISTORICAL_DELTA',
    provider_review: r46.source, selected_provider_receipts: selected,
    consumer_review: consumer.report, consumer_receipt: consumer.capture.receipt,
    command_successor_receipt: join(artifacts, 'W4/remediation/R60-CR20-23-AO25-20251025/receipt.json'),
    comparisons: aoComparisons,
    remaining: 'Provider R46 and consumer713 reviews are separate bounded opinions. R60 command-capture successor matches current handler;bundle/original3320 match713. These selected files do not establish equal complete dependency closure or full Gateway shutdown. Original root OPEN status and red receipts are preserved as history,with this current bounded disposition alongside.',
  },
  pl04: {
    status: 'CURRENT_METHODS_EQUAL_ORIGINAL_UNREPAIRED_COUNTEREXAMPLE', comparisons: pluginComparisons,
    receipt: join(artifacts, 'W5/r3300-plugin-refresh-admission-4290-a/receipt.json'),
    remaining: 'dispose waits admitted refresh before registry drain;all three contribution acquisition methods still omit disposalRequested fencing. Existing0/1 is retained,no rerun or production repair;repair authorization and independent review remain pending.',
  },
  task_a2a: {
    status: 'CURRENT_PORT_SCOPE_RECONCILED_NO_AGENT_MESSAGE_CONTRACT', file: taskPort, methods: taskMethods,
    original_selected_evidence: taskReuse.selected_evidence.map(item => ({ run_id: item.run_id, assertions: item.assertions, artifact: item.artifact })),
    comparisons: taskComparisons,
    remaining: 'Port controls background shell tasks with session access;no agent recipient/message delivery API. Old task evidence remains named and bounded;changed selected inputs are recorded without promoting old greens to current closure. Gateway/subagent A2A peer delivery,shared historical query,Linux constrained execution and process cleanup retain their separate duties. No blanket A2A PASS or blanket N/A.',
  },
  behavior_runs_added: 0, production_edits: 0, counts: { runs: 919, coordination_rows: 412, raw_defects: 73, clauses: 531 },
  original_accounting: '67 findings/1096 unchanged', windows: 'USER_EXCLUDED_NOT_TESTED',
  local_exhaustion_proven: false, whole_clause_pass: false, goal_complete: false,
};
assert.equal(rows('runs.jsonl').length, 919); assert.equal(rows('coordination-requests.jsonl').length, 411);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Remaining Index Successor\n\n919 runs/412 coordination rows/73 raw defects/531 clauses;no new behavior execution or production edits. Original67/1096 unchanged;goal ACTIVE;whole_clause_pass=false. Historical3720 index is preserved.\n\nCron topology is decided by the user:multiple independent Gateway/process writers are required and expectedRevision must fence across processes. Reuse current-requirement correspondence,R57/R58/R59 and public started Manager CAS1/1. ${result.cron.remaining}\n\nAO22:${result.ao22.status}. R46 provider3/3 plus independent1/1,original3320 composite2/2,and W5 consumer7137/7 retain their independent bounded scopes. Current bundle/original3320 equal713;current handler equals R60 command-capture candidate12/12. ${result.ao22.remaining}\n\nPL04:${result.pl04.status}. Four current methods equal original4290 red candidate. ${result.pl04.remaining}\n\nTask A2A:${result.task_a2a.status}. Current methods:${taskMethods.join(',')}. Historical1650 names three exact task assertions. ${taskComparisons.filter(item => !item.current_equal).length}/${taskComparisons.length} selected source comparisons have drift. ${result.task_a2a.remaining}\n\nRemaining owner/protocol requirements include durable source/retention/watermarks,native event-loss semantics,AO dead-owner locks,physical release outcomes,full assembly graph,shared PlanTodo and provider dual-failure;constrained Linux and real peer profiles still require their exact environment. Existing executed local/native evidence is retained. Windows USER_EXCLUDED_NOT_TESTED;local exhaustion is not established.\n`);
const queueFile = join(base, 'coordination-requests.jsonl'), last = read(queueFile).trimEnd().split('\n').at(-1);
replace(queueFile, last, last + '\n' + JSON.stringify({ request_id: 'W5-REMAINING-SUCCESSOR-20261025', report, status: result.status, behavior_runs_added: 0, whole_clause_pass: false }));
for (const before of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['W5-AO-22', 'W5-PL-04'].includes(row.id)) continue;
  assert.equal(row.remaining_successor_20261025, undefined);
  row.remaining_successor_20261025 = { report, status: row.id === 'W5-AO-22' ? result.ao22.status : result.pl04.status, original_status_preserved: row.status, whole_clause_pass: false };
  replace(join(base, 'defects.jsonl'), before, JSON.stringify(row));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 remaining-index successor:multiwriter requirement confirmed;AO22 separate bounded provider/consumer plus current command correspondence retained;PL04 current four methods equal original uncorrected red;task shell-port A2A applicability reconciled.919 runs/412 queue/73 defects/531 clauses;no behavior rerun/production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ ao_equal: aoComparisons.length, plugin_equal: pluginComparisons.length, task_changed: taskComparisons.filter(item => !item.current_equal).map(item => item.file), behavior_runs_added: 0 }));
