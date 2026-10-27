import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import fs from 'node:fs/promises';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const routeFile = 'ui/server/routes/onboarding.js';
const ast = ts.createSourceFile(routeFile, readFileSync(routeFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const route = ast.statements.find(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)
  && node.expression.expression.getText(ast) === 'router.post' && node.expression.arguments[0]?.text === '/workspaces');
assert.ok(route);
const helpers = ast.statements.filter(node => ts.isFunctionDeclaration(node)
  && ['apiError', 'text', 'hasOnlyKeys', 'parseCloneUrl', 'abortOnDisconnect', 'createInFlightLimiter'].includes(node.name?.text))
  .map(node => node.getText(ast)).join('\n');
const projectsFile = 'ui/server/routes/projects.js';
const projectsAst = ts.createSourceFile(projectsFile, readFileSync(projectsFile, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const cloneHelper = projectsAst.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'cloneGitHubRepository');
assert.ok(cloneHelper);

for (const trigger of ['abort', 'timeout']) {
  test(`original Onboarding route ${trigger} retains stage, lock and admission through native child close`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'onboarding-native-clone-'));
    const firstWorkspace = path.join(root, 'first'), nextWorkspace = path.join(root, 'next');
    const lock = path.join(firstWorkspace, 'repository.pilotdeck-clone.lock');
    const children = [], calls = [], removals = [], logs = [], timers = new Set();
    let firstStage, firstClosed = false, seq = 0, deadline, escalation, launch;
    const launched = new Promise(resolve => { launch = resolve; });
    const fsSlot = new Proxy(fs, { get(target, key) {
      if (key === 'rm' || key === 'unlink') return async (...args) => {
        if (args[0] === firstStage || args[0] === lock) {
          assert.equal(firstClosed, true, 'original route cleaned owned namespace before native close');
          removals.push(args[0]);
        }
        return target[key](...args);
      };
      return target[key];
    } });
    const clone = vm.runInNewContext(cloneHelper.getText(projectsAst).replace(/^export /, '') + '\ncloneGitHubRepository', {
      Error, URL, Number, process: { env: {}, platform: process.platform },
      logUiServerCatch: (...args) => logs.push(args),
      spawn(_command, args) {
        const stage = args.at(-1); mkdirSync(stage); writeFileSync(path.join(stage, 'owned.txt'), 'owned stage');
        const first = children.length === 0;
        if (first) firstStage = stage;
        const child = spawn(process.execPath, ['-e', first
          ? "process.on('SIGTERM', () => {}); process.stdout.write('ready'); setInterval(() => {}, 1000);"
          : "process.stdout.write('ready');"], { stdio: ['ignore', 'pipe', 'pipe'], env: { PILOTDECK_TELEMETRY_ENABLED: '0' } });
        const kills = [], originalKill = child.kill.bind(child);
        child.kill = signal => { kills.push(signal); return originalKill(signal); };
        const closed = once(child, 'close');
        children.push({ child, closed, kills });
        if (first) {
          child.once('close', () => { firstClosed = true; });
          child.stdout.once('data', launch);
        }
        return child;
      },
      setTimeout(fn, ms) {
        const timer = { fn, ms, unref() {} }; timers.add(timer);
        if (ms === 1234) deadline = timer;
        if (ms === 5000) escalation = timer;
        return timer;
      },
      clearTimeout: timer => timers.delete(timer),
    });
    const handler = vm.runInNewContext(helpers + '\nconst cloneInFlight = createInFlightLimiter(2, 1);\n'
      + route.expression.arguments[1].getText(ast)
        .replace("await import('../projects.js')", 'projectModule')
        .replace("await import('./projects.js')", 'workspaceModule'), {
      Error, Map, Set, Object, URL, path, AbortController, fs: fsSlot, fsConstants: { W_OK: 2 }, CLONE_TIMEOUT_MS: 1234,
      randomUUID: () => `owned-${++seq}`, logUiServerCatch: (...args) => logs.push(args),
      projectModule: { async addProjectManually(name) { calls.push(name); return { name: 'registered' }; } },
      workspaceModule: { validateWorkspacePath: async name => ({ valid: true, resolvedPath: name }), cloneGitHubRepository: clone },
    });
    function request(workspace) {
      const req = new EventEmitter(), res = new EventEmitter();
      Object.assign(req, { body: { type: 'new', path: workspace, githubUrl: 'https://controlled.invalid/repository.git' }, user: { id: 'same-user' } });
      Object.assign(res, { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; }, setHeader() {} });
      const pending = handler(req, res);
      return { req, res, pending };
    }
    let first;
    try {
      first = request(firstWorkspace); await launched;
      if (trigger === 'abort') first.req.emit('aborted');
      else { timers.delete(deadline); deadline.fn(); }
      assert.deepEqual(children[0].kills, ['SIGTERM']);
      assert.equal(firstClosed, false);
      assert.equal(await fs.readFile(path.join(firstStage, 'owned.txt'), 'utf8'), 'owned stage');
      await fs.access(lock); assert.equal(removals.length, 0);
      const refused = request(nextWorkspace); await refused.pending;
      assert.equal(refused.res.statusCode, 429); assert.equal(refused.res.body.code, 'RATE_LIMITED');
      assert.equal(children.length, 1); assert.equal(calls.length, 0);
      timers.delete(escalation); escalation.fn();
      await first.pending;
      assert.equal(firstClosed, true); assert.equal(children[0].child.signalCode, 'SIGKILL');
      assert.deepEqual(children[0].kills, ['SIGTERM', 'SIGKILL']);
      assert.equal(removals.length, 2); assert.deepEqual(await fs.readdir(firstWorkspace), []);
      assert.equal(calls.length, 0);
      if (trigger === 'abort') assert.equal(first.res.body, null);
      else assert.equal(first.res.body.code, 'GIT_CLONE_FAILED');
      const successor = request(nextWorkspace); await successor.pending;
      assert.equal(successor.res.statusCode, 201); assert.equal(children.length, 2);
      assert.deepEqual(calls, [path.join(nextWorkspace, 'repository')]);
      assert.equal(await fs.readFile(path.join(nextWorkspace, 'repository', 'owned.txt'), 'utf8'), 'owned stage');
      for (const r of [first, refused, successor]) {
        assert.equal(r.req.listenerCount('aborted'), 0); assert.equal(r.res.listenerCount('close'), 0);
      }
      assert.equal(timers.size, 0);
    } finally {
      for (const { child, closed } of children) {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        await closed;
      }
      if (first) await first.pending;
      await fs.rm(root, { recursive: true, force: true });
    }
  });
}
