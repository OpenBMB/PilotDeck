import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture() {
  const source = readFileSync('ui/server/routes/projects.js', 'utf8');
  const create = source.slice(source.indexOf("router.post('/create-workspace'"),
    source.indexOf('/**\n * Helper function to get GitHub token'));
  const progress = source.slice(source.indexOf("router.get('/clone-progress'"),
    source.indexOf('/**\n * Helper function to clone a GitHub repository'));
  assert.ok(create.includes('await fs.rm(absolutePath'));
  assert.ok(progress.includes('await fs.rm(absolutePath'));
  const routes = new Map();
  const workspace = '/virtual/w6/existing-workspace';
  const files = new Map([[workspace, 'directory'], [`${workspace}/notes.txt`, 'preexisting work']]);
  const removals = [];
  const fail = () => { throw new Error('Unexpected late clone/project operation'); };
  runInNewContext(`${create}\n${progress}`, {
    router: {
      post(route, handler) { routes.set(`POST ${route}`, handler); },
      get(route, handler) { routes.set(`GET ${route}`, handler); },
    },
    fs: {
      async mkdir(target, options) {
        assert.equal(target, workspace);
        assert.equal(options.recursive, true);
        if (!files.has(target)) files.set(target, 'directory');
      },
      async rm(target, options) {
        removals.push({ target, recursive: options.recursive, force: options.force });
        for (const key of files.keys()) if (key === target || key.startsWith(`${target}/`)) files.delete(key);
      },
      access: fail, stat: fail,
    },
    validateWorkspacePath: async target => ({ valid: true, resolvedPath: target }),
    getGithubTokenById: async () => null,
    addProjectManually: fail, cloneGitHubRepository: fail, spawn: fail,
    logUiServerCatch() {}, console: { error() {} }, process: { env: {} }, path,
  });
  let statusCode = 200;
  let body;
  let ended = false;
  const chunks = [];
  const response = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
    setHeader() {}, flushHeaders() {},
    write(chunk) { chunks.push(chunk); }, end() { ended = true; },
  };
  return { routes, workspace, files, removals, response,
    result: () => ({ statusCode, body, ended, chunks }) };
}

for (const route of ['POST /create-workspace', 'GET /clone-progress']) {
  test(`${route} preserves preexisting workspace when stored token is missing`, async () => {
    const f = fixture();
    const input = { workspaceType: 'new', path: f.workspace,
      githubUrl: 'https://example.invalid/repository.git', githubTokenId: '7' };
    await f.routes.get(route)({ body: input, query: input, user: { id: 1 } }, f.response);
    const result = f.result();
    if (route.startsWith('POST')) {
      assert.equal(result.statusCode, 404);
      assert.equal(result.body.error, 'GitHub token not found');
    } else {
      assert.equal(result.ended, true);
      assert.match(result.chunks.join(''), /GitHub token not found/);
    }
    assert.equal(f.files.get(`${f.workspace}/notes.txt`), 'preexisting work',
      `Missing token removed preexisting data: ${JSON.stringify(f.removals)}`);
    assert.equal(f.removals.length, 0);
  });
}
