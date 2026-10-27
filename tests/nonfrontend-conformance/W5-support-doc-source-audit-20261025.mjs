import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(join(root, file), 'utf8');
const docs = ['products/_example/README.md', 'products/_example/plugins/example-compliance/commands/audit-report.md',
  'products/pilotdeck-staffdeck-sop/ACCEPTANCE-ONECLICK-1016.zh-CN.md'];
const sources = ['package.json', 'scripts/start-native-sop.mjs', 'ui/server/localSopRuntime.mjs',
  'ui/server/webRuntimeSupervisor.js', 'src/pilot/paths.ts', 'src/extension/plugins/discovery/discoverLocalPlugins.ts',
  'src/extension/plugins/runtime/PluginRuntime.ts', 'products/_example/plugins/example-compliance/plugin.json',
  'products/_example/plugins/example-compliance/hooks/hooks.json'];
const inputState = [...docs, ...sources].map(path => ({ path, size: statSync(join(root, path)).size,
  mtime_ms: statSync(join(root, path)).mtimeMs }));
const shellChecks = [];
for (const file of docs) {
  const blocks = [...read(file).matchAll(/^```(?:bash|sh)\s*\n([\s\S]*?)^```/gm)];
  for (const [index, block] of blocks.entries()) {
    const result = spawnSync('/bin/bash', ['-n'], { input: block[1], encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr); shellChecks.push({ file, block: index + 1, exit: result.status, execution: false });
  }
}
assert.equal(shellChecks.length, 3);
const packageJson = JSON.parse(read('package.json'));
assert.equal(packageJson.scripts['start:sop'], 'node scripts/start-native-sop.mjs');
assert.ok(packageJson.scripts.server.includes('src/cli/pilotdeck.ts server'));
const hook = JSON.parse(read(sources.at(-1)));
assert.deepEqual(Object.keys(hook), ['PreToolUse']);
const command = hook.PreToolUse[0].hooks[0].command;
assert.ok(command.includes('process.env.PILOTDECK_AUDIT_LOG_PATH ||'));
assert.ok(command.includes('/tmp/pilotdeck-audit.log')); assert.equal(command.includes('sessionId'), false);
const report = 'reviews/support-doc-source-audit-20261025.md';
const result = { status: 'THREE_DOCUMENT_EXACT_SOURCE_SEMANTICS_AUDITED', documents: docs,
  input_state: inputState, shell_syntax_checks: shellChecks,
  example_readme: { source: ['src/pilot/paths.ts:55', 'src/extension/plugins/runtime/PluginRuntime.ts:518',
    'src/extension/plugins/discovery/discoverLocalPlugins.ts:27', 'package.json:37'],
    conclusion: 'Global/project plugin directory paths and directory symlink discovery correspond to current source;server command exists. Merge overlay and brand future-placeholder wording are scoped example instructions,not auto-loaded product composition.',
    command_limit: 'cp/ln/npm commands parsed only. ln example assumes destination parent exists,unquoted current path has no shell whitespace support,and command is not generally idempotent. No symlink or server was created.' },
  audit_prompt: { source: ['products/_example/plugins/example-compliance/hooks/hooks.json:2'],
    conclusion: 'Current prompt says current-session audit summary but hook appends no session identity to one shared path. Grouping tools from this file cannot establish current-session isolation. Prompt hardcodes default /tmp path while hook supports PILOTDECK_AUDIT_LOG_PATH;configured override is not represented. Hook currently declares PreToolUse only;manifest before/after description overstates the shipped hook set.',
    disposition: 'CONCRETE_DOCUMENT_AND_MANIFEST_SEMANTIC_DIFFERENCES_PENDING_PRODUCT_OWNER;no file edit or new canonical defect count.' },
  oneclick: { source: ['package.json:28', 'scripts/start-native-sop.mjs:10', 'scripts/start-native-sop.mjs:24',
    'ui/server/localSopRuntime.mjs:19', 'ui/server/localSopRuntime.mjs:54', 'ui/server/localSopRuntime.mjs:110',
    'ui/server/webRuntimeSupervisor.js:420', 'ui/server/webRuntimeSupervisor.js:461', 'ui/server/webRuntimeSupervisor.js:267'],
    conclusion: 'Current source matches v3 managed startup structure:explicit localRuntime enable and pilotdeck/portable-sop/sop-http-v3 binding,profile-preserving build,Runtime readiness before Web,configuration-ready Gateway,Python>=3.11 check and venv/pip reuse. v4 returns no local v3 config and is separately owned. Source defaults Runtime8091;reported27591 belongs to historical private profile,not product default.',
    historical_limits: 'Document-specific private27591/27593/27595 deployment,Python3.12 observation,2/15/26 historical test counts,build/noEmit success,three-port SIGINT release and untouched LaunchAgent deployment cannot be independently established from current source. Do not rerun historical startup/build/install or inspect external credentials. Those remain historical claims requiring original receipts/environment;current source correspondence alone is not execution acceptance.' },
  remaining: 'Only three named documents examined. Other historical support documents and embedded languages remain concrete local source work. No162/53/109 or E04/E05 recount;no installer/build/startup/provider/UI execution. Existing config/prompt runtime receipts reused without new credit.',
  behavior_runs_added: 0, whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, text) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n'
  + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(readFileSync(file, 'utf8').includes(before)); patch += '*** Update File: ' + file + '\n@@\n'
  + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Support Document Source Semantics\n\n' + [result.status,
  result.example_readme.conclusion, result.example_readme.command_limit, result.audit_prompt.conclusion,
  result.audit_prompt.disposition, result.oneclick.conclusion, result.oneclick.historical_limits, result.remaining,
  'Three bash blocks pass bash -n through stdin;no embedded command executed. Exact source anchors,size/mtime and boundaries retained in JSON companion.1000 runs/481 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'
].join('\n\n') + '\n');
const queue = join(base, 'coordination-requests.jsonl'), last = readFileSync(queue, 'utf8').trimEnd().split('\n').at(-1);
assert.equal(readFileSync(queue, 'utf8').trimEnd().split('\n').length, 480);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-SUPPORT-DOC-SOURCE-AUDIT-20261025', status: result.status,
  report, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false }));
let linked = 0;
for (const before of readFileSync(join(base, 'clauses.jsonl'), 'utf8').trimEnd().split('\n')) {
  const row = JSON.parse(before); if (row.clause_id !== 'support-product/CODE') continue;
  row.support_doc_source_audit_20261025 = { report, documents: docs, shell_blocks_syntax_only: 3,
    semantic_differences: ['shared audit path lacks current-session identity', 'audit prompt omits configured override', 'manifest before/after vs PreToolUse-only'],
    historical_execution_not_recertified: true, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = readFileSync(file, 'utf8').split('\n')[0];
  replace(file, first, '2026-10-25 support source audit:three named README/prompt/startup documents,three bash-n-only blocks;current startup/source correspondence and audit session/path/phase differences explicit,historical execution not recertified.1000 runs/481 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
for (const item of inputState) { const stat = statSync(join(root, item.path)); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ documents: 3, shell_syntax_checks: 3, execution: false, linked, counts: [1000, 481, 73, 531] }));
