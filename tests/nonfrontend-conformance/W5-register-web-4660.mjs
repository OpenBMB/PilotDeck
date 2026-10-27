import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 715); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 213);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4650-web-846-a';
const run = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 20); assert.deepEqual(run.drift, []);
assert.deepEqual(run.current_drift, ['ui/server/index.js']);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
for (const p of run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
function extracted(path, name) {
  const ast = ts.createSourceFile('index.js', read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const node = ast.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name); assert.ok(node); return node.getText(ast);
}
assert.equal(extracted(join(cwd, 'ui/server/index.js'), 'startServer'), extracted(join(root, 'ui/server/index.js'), 'startServer'));
assert.notEqual(extracted(join(cwd, 'ui/server/index.js'), 'handlePluginWsProxy'), extracted(join(root, 'ui/server/index.js'), 'handlePluginWsProxy'));
for (const file of JSON.parse(read(run.candidate)).files.filter(f => f !== 'ui/server/index.js')) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const preservedRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/preserved-cron-repair-4620';
const preservation = JSON.parse(read(join(preservedRoot, 'preservation.json'))).preserved;
const runtimePath = join(cwd, 'src/cron/runtime/CronRuntime.ts'), managerPath = join(cwd, 'src/cron/runtime/CronManager.ts');
let expectedRuntime = read(preservation.find(p => p.original === runtimePath).copy);
for (const [method, type, internal, fields] of [
  ['deleteTask', 'CronDelete', 'deleteTaskInternal', 'taskId: input.taskId, projectKey: input.projectKey, stopRunning: input.stopRunning'],
  ['runTaskNow', 'CronRunNow', 'runTaskNowInternal', 'taskId: input.taskId, projectKey: input.projectKey'],
]) {
  const before = `  ${method}(input: ${type}Input): Promise<${type}Result> {\n    return this.trackControl(() => this.${internal}(input));\n  }`;
  const after = `  ${method}(input: ${type}Input): Promise<${type}Result> {\n    if (this.stopping) return Promise.reject(new Error("Cron runtime is draining or stopped."));\n    try {\n      const command = { ${fields} };\n      return this.trackControl(() => this.${internal}(command));\n    } catch (error) {\n      return Promise.reject(error);\n    }\n  }`;
  assert.ok(expectedRuntime.includes(before)); expectedRuntime = expectedRuntime.replace(before, after);
}
assert.equal(read(runtimePath), expectedRuntime);
let expectedManager = read(preservation.find(p => p.original === managerPath).copy);
for (const [method, type, fields, absent] of [
  ['deleteTask', 'CronDelete', 'taskId: input.taskId, projectKey: input.projectKey, stopRunning: input.stopRunning', '{ deleted: false }'],
  ['runTaskNow', 'CronRunNow', 'taskId: input.taskId, projectKey: input.projectKey', '{ started: false, reason: "not_found" }'],
]) {
  const before = `  async ${method}(input: ${type}Input): Promise<${type}Result> {\n    const runtime = await this.resolveTaskRuntime(input.taskId, input.projectKey);\n    if (!runtime) return ${absent};\n    return runtime.${method}(input);\n  }`;
  const after = `  async ${method}(input: ${type}Input): Promise<${type}Result> {\n    this.assertAccepting();\n    const command = { ${fields} };\n    const runtime = await this.resolveTaskRuntime(command.taskId, command.projectKey);\n    if (!runtime) return ${absent};\n    return runtime.${method}(command);\n  }`;
  assert.ok(expectedManager.includes(before)); expectedManager = expectedManager.replace(before, after);
}
assert.equal(read(managerPath), expectedManager);
const scripts = ['W5-review-telemetry-4560.mjs', 'W5-register-review-delete-4590.mjs', 'W5-register-abort-input-4610.mjs', 'W5-preserve-cron-repair-4620.mjs',
  'W5-register-cron-repair-4640.mjs', 'W5-review-web-4650.mjs', 'W5-register-web-4660.mjs'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const file of scripts) { const result = spawnSync(process.execPath, ['--check', file], { cwd, encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr); }
const tests = ['W5-cron-delete-input-4570.spec.ts', 'W5-cron-delete-active-input-4580.spec.ts', 'W5-ao-abort-input-4600.spec.ts', 'W5-cron-owned-command-4630.spec.ts'].map(f => 'tests/nonfrontend-conformance/' + f);
for (const file of [...scripts, ...tests]) assert.ok(!read(join(cwd, file)).split('\n').some(l => /[\t ]+$/.test(l)), file);
const diff = spawnSync('git', ['diff', '--check', '--', 'src/cron/runtime/CronRuntime.ts', 'src/cron/runtime/CronManager.ts', ...scripts, ...tests], { cwd, encoding: 'utf8' }); assert.equal(diff.status, 0, diff.stdout + diff.stderr);
const report = 'reviews/web-independent-4660.md', structured = 'reviews/web-independent-4660.json';
const evidence = { id: 'W5-4660-WEB846', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', run: { ...run, receipt: join(root, 'receipt.json') },
  proven: 'Exact frozen846 independently20/20. Original840 two native held-response rollback/cancel assertions retained with only explicit empty wss dependency slot;original844 two native upgrade assertions unchanged prefix. HTTP/ws both close once;paused native peer keeps original socket CLOSING and blocks terminal/knowledge/exit,then close1001 precedes cleanup and sole correct exit. WebSocket-only refusal retains exact Error;combined refusal retains both originals and blocks cleanup/exit. Prior HTTP and knowledge controls green.13 original author/red records bytes-mtime intact.',
  current_source_boundary: 'Eight of nine frozen/current inputs equal;index.js differs only in later handlePluginWsProxy changes observed by diff. Executed AST-extracted startServer byte-equal current. No full-file closure or plugin proxy acceptance from this run.',
  remaining: 'Historical784 bounded HTTP-shutdown acceptance preserved;846 replaces842 as reviewed frozen candidate,not a whole lifecycle PASS. Installed full Web,plugin upstream closure,admitted async message completion,PTY process exit,other startup resource rollback,permanent hung peer/deadline and Windows remain unproved. Native sockets are real private loopback;signals/process.exit and most dependencies controlled.',
  production_edits: [], whole_clause_pass: false, repaired_group_increment: 2,
  focused_validation: { syntax_scripts: scripts.length, cron_production_delta_exact: 'Two pre-edit baselines plus only four authorized method bodies;all other bytes preserved', behavior_rerun: false } };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Web846 Independent Review4660\n\n' + evidence.proven + '\n\n' + evidence.current_source_boundary + '\n\n' + evidence.remaining + '\n\nTwo bounded new groups:startup acquired-HTTP rollback and upgraded-socket drain;historical784 HTTP group not recounted. Exact two-file Cron repair delta verified against saved pre-edit baselines,seven new scripts syntax clean;no behavior rerun for this metadata check.716 unique W5 runs/386 selected W5 names/72 W6 groups/214 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;no local-exhaustion claim.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), review_report: report, independent_disposition: evidence.status }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'Coordinator/W6 Web', status: evidence.status, report,
  request: evidence.proven + ' ' + evidence.current_source_boundary + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], w5_runs: 716, selected_w5_green_names: 386,
  bounded_w6_repaired_groups: 72, queue_rows: 214, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4660:846 independently20/20 original840/844 assertions retained,HTTP/ws dual close1001 and exact single/combined refusal bounded accepted;two groups70->72. startServer equals current despite later proxy-only full-file drift;784 historic scope retained. CR17/18 exact authorized four-method production delta verified,frozen4630-b awaiting Coordinator/W4.716 runs/386 names/72 groups/214 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 716, w6_groups: 72, queue: 214, web: evidence.status, cron: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW', goal: 'ACTIVE' }));
