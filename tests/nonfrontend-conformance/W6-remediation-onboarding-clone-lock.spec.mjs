import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const file = 'ui/server/routes/onboarding.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const route = ast.statements.find(node => ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)
  && node.expression.expression.getText(ast) === 'router.post' && node.expression.arguments[0]?.text === '/workspaces');
assert.ok(route);
const helpers = ast.statements.filter(node => ts.isFunctionDeclaration(node)
  && ['apiError', 'text', 'hasOnlyKeys', 'parseCloneUrl', 'abortOnDisconnect', 'createInFlightLimiter'].includes(node.name?.text))
  .map(node => node.getText(ast)).join('\n');
const handlerSource = route.expression.arguments[1].getText(ast)
  .replace("await import('../projects.js')", 'projectModule')
  .replace("await import('./projects.js')", 'workspaceModule');

for (const mode of ['close-failure', 'close-persistent', 'close-unlink-failure', 'unlink-failure', 'collision', 'success', 'clone-failure']) {
  test(`Onboarding original clone lock ownership and cleanup: ${mode}`, async () => {
    assert.ok(process.env.W6_ARTIFACT_ROOT);
    const root = await fs.mkdtemp(path.join(process.env.W6_ARTIFACT_ROOT, 'onboarding-clone-lock-'));
    const workspace = path.join(root, 'workspace'), final = path.join(workspace, 'repository');
    const lock = final + '.pilotdeck-clone.lock';
    const closeFailure = new Error('controlled close failure');
    const unlinkFailure = new Error('controlled unlink failure');
    const handles = [], removed = [], calls = [], logs = [];
    let failed = false, closes = 0;
    const fsSlot = new Proxy(fs, { get(target, key) {
      if (key === 'open') return async (...args) => {
        const handle = await fs.open(...args); handles.push(handle);
        return { async close() {
          closes++;
          if (mode === 'close-persistent' || (mode.startsWith('close-') && !failed)) { failed = true; throw closeFailure; }
          await handle.close();
        } };
      };
      if (key === 'unlink') return async name => {
        removed.push(name);
        if (mode.includes('unlink-failure')) throw unlinkFailure;
        return fs.unlink(name);
      };
      return target[key];
    } });
    const handler = vm.runInNewContext(helpers + '\nconst cloneInFlight = createInFlightLimiter(2, 1);\n' + handlerSource, {
      Error, Map, Set, Object, URL, path, AbortController, fs: fsSlot, fsConstants: { W_OK: 2 }, CLONE_TIMEOUT_MS: 300000,
      randomUUID: () => 'owned-stage', logUiServerCatch: (...args) => logs.push(args),
      projectModule: { async addProjectManually(name) { calls.push(['project', name]); return { name: 'registered' }; } },
      workspaceModule: { validateWorkspacePath: async name => ({ valid: true, resolvedPath: name }),
        async cloneGitHubRepository(_url, stage) {
          calls.push(['clone', stage]);
          await fs.mkdir(stage); await fs.writeFile(path.join(stage, 'cloned.txt'), 'owned clone bytes');
          if (mode === 'clone-failure') throw new Error('controlled clone failure');
        } },
    });
    async function run() {
      const req = new EventEmitter(), res = new EventEmitter();
      Object.assign(req, { body: { type: 'new', path: workspace, githubUrl: 'https://controlled.invalid/repository.git' }, user: { id: 'user' } });
      Object.assign(res, { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; },
        json(value) { this.body = value; return this; }, setHeader() {} });
      await handler(req, res);
      assert.equal(req.listenerCount('aborted'), 0); assert.equal(res.listenerCount('close'), 0);
      return res;
    }
    try {
      await fs.mkdir(workspace);
      if (mode === 'collision') await fs.writeFile(lock, 'unowned lock');
      const response = await run();
      if (mode === 'collision') {
        assert.equal(response.statusCode, 409); assert.equal(await fs.readFile(lock, 'utf8'), 'unowned lock');
        assert.equal(removed.length, 0); assert.equal(calls.length, 0);
      } else {
        const names = await fs.readdir(workspace);
        assert.equal(names.includes(path.basename(lock)), mode.includes('unlink-failure'), 'unexpected owned lock residue');
        assert.equal(removed.length, 1);
        if (mode.startsWith('close-')) {
          assert.equal(response.statusCode, 409); assert.equal(calls.length, 0); assert.equal(closes, 2);
          assert.ok(logs.some(row => row[1] === closeFailure));
          if (mode === 'close-failure') { const retry = await run(); assert.equal(retry.statusCode, 201); }
        } else if (mode === 'success' || mode === 'unlink-failure') {
          assert.equal(response.statusCode, 201); assert.equal(await fs.readFile(path.join(final, 'cloned.txt'), 'utf8'), 'owned clone bytes');
          assert.equal(calls.filter(row => row[0] === 'project').length, 1);
        } else {
          assert.equal(response.body.code, 'GIT_CLONE_FAILED'); assert.deepEqual(names, []);
          assert.equal(calls.filter(row => row[0] === 'project').length, 0);
        }
        if (mode.includes('unlink-failure')) assert.ok(logs.some(row => row[1] === unlinkFailure));
      }
    } finally {
      for (const handle of handles) await handle.close().catch(() => {});
      await fs.rm(root, { recursive: true, force: true });
    }
  });
}
