import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function fixture({ result = { started: true }, error } = {}) {
  const calls = [];
  const source = readFileSync('ui/server/always-on-slash.js', 'utf8')
    .replace(/^import .*?;\n/gms, '').replaceAll('export function ', 'function ')
    .replaceAll('export async function ', 'async function ').replace(/export \{[\s\S]*?\};/g, '');
  const api = vm.runInNewContext(source + '\n({executeAlwaysOnSlashCommand,parseAlwaysOnSlashArgs})', {
    Error, logUiServerCatch() {}, sortCronJobsByCreatedAt: jobs => jobs,
    getPilotDeckGateway: async () => { calls.push(['gateway']); return { cronRunNow: async input => { calls.push(['run', JSON.parse(JSON.stringify(input))]); if (error) throw error; return result; } }; },
    getProjectCronJobsOverview: async name => { calls.push(['cron-list', name]); return { jobs: [] }; },
    getProjectDiscoveryPlansOverview: async name => { calls.push(['plan-list', name]); return { plans: [] }; },
    rerunDiscoveryPlan: async (name, id) => { calls.push(['plan-run', name, id]); return { runId: 'original-run' }; },
  });
  return { calls, run: (args, context) => api.executeAlwaysOnSlashCommand(args, context), parse: args => JSON.parse(JSON.stringify(api.parseAlwaysOnSlashArgs(args))) };
}
const project = { projectName: 'selected', projectPath: '/workspace/selected' };

test('Original CronManager blank project key searches loaded projects while selected key stays scoped', async () => {
  const ts = await import('typescript');
  const source = readFileSync('src/cron/runtime/CronManager.ts', 'utf8');
  const start = source.indexOf('  private async resolveTaskRuntime(');
  const end = source.indexOf('  private async resolveStopRuntime(', start);
  assert.ok(start >= 0 && end > start);
  const compiled = ts.default.transpileModule('class SelectedManager {\n' + source.slice(start, end) + '\n}', {
    compilerOptions: { target: ts.default.ScriptTarget.ES2022 },
  }).outputText;
  const Manager = vm.runInNewContext(compiled + '\nSelectedManager');
  const manager = new Manager(); const unrelated = { listTasks: async () => ({ tasks: [{ taskId: 'same-id' }] }) };
  manager.assertAccepting = () => {};
  manager.runtimes = new Map([['/workspace/unrelated', unrelated]]);
  manager.ensureRuntime = async key => { assert.equal(key, project.projectPath); return { listTasks: async () => ({ tasks: [] }) }; };
  assert.equal(await manager.resolveTaskRuntime('same-id', ''), unrelated);
  assert.equal(await manager.resolveTaskRuntime('same-id', project.projectPath), undefined);
});

for (const projectPath of [undefined, '', '  ']) test(`Always-On cron refuses missing selected project path ${JSON.stringify(projectPath)}`, async () => {
  const f = fixture();
  const response = await f.run(['run', 'cron', 'same-id'], { projectName: 'selected', projectPath });
  assert.deepEqual(f.calls, []);
  assert.match(response.data.content, /project/i);
  assert.doesNotMatch(response.data.content, /Started cron job/);
});

test('Always-On cron preserves exact selected project and task identity', async () => {
  const f = fixture(); const response = await f.run(['RUN', 'jobs', ' same-id '], { projectName: ' selected ', projectPath: ' /workspace/selected ' });
  assert.deepEqual(f.calls, [['gateway'], ['run', { taskId: 'same-id', projectKey: '/workspace/selected' }]]);
  assert.match(response.data.content, /Started cron job `same-id`/);
});

for (const reason of ['not_found', 'already_running']) test(`Always-On cron retains original ${reason} refusal`, async () => {
  const f = fixture({ result: { started: false, reason } });
  const response = await f.run(['run', 'cron', 'same-id'], project);
  assert.equal(f.calls.filter(call => call[0] === 'run').length, 1);
  assert.match(response.data.content, reason === 'not_found' ? /No cron job found/ : /already running/);
  assert.doesNotMatch(response.data.content, /Started cron job/);
});

test('Always-On dependency failure remains visible without a retry', async () => {
  const f = fixture({ error: new Error('original refusal') });
  assert.match((await f.run(['run', 'cron', 'same-id'], project)).data.content, /original refusal/);
  assert.equal(f.calls.filter(call => call[0] === 'run').length, 1);
});

test('Always-On plan and list retain their original project-name bindings', async () => {
  const f = fixture();
  const response = await f.run(['run', 'plan', 'plan-id'], project);
  assert.match(response.data.content, /original-run/);
  await f.run(['list'], project);
  assert.deepEqual(f.calls, [['plan-run', 'selected', 'plan-id'], ['cron-list', 'selected'], ['plan-list', 'selected']]);
});

test('Always-On missing project and malformed command acquire no dependencies', async () => {
  const f = fixture(); await f.run(['run', 'cron', 'same-id'], {});
  await f.run(['run', 'cron', 'same-id', 'extra'], project);
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.parse(['status', 'cron-jobs', ' same-id ']), { action: 'status', target: 'cron', id: 'same-id' });
});
