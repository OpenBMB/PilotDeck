import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const requireUi = createRequire(path.resolve('ui/package.json'));
const express = requireUi('express');
async function fixture(t, { legacy, scoped, missing = false } = {}) {
  const reads = [], scopes = [];
  const source = readFileSync('ui/server/routes/mcp.js', 'utf8')
    .replace(/^import .*?;\n/gms, '')
    .replaceAll('import.meta.url', JSON.stringify(new URL('../../ui/server/routes/mcp.js', import.meta.url).href))
    .replace('export default router;', ';router;');
  const router = runInNewContext(source, { express, path, os: { homedir: () => '/fixture/home' }, fileURLToPath, dirname: path.dirname,
    process: { cwd: () => '/fixture/project' }, console: { log() {}, error() {} }, logUiServerCatch() {},
    fs: { async readFile(file) { reads.push(file); if (missing) throw Object.assign(new Error('missing'), { code: 'ENOENT' }); return JSON.stringify(legacy ?? { mcpServers: { original: { command: 'fixture-command', args: ['--fixture'] } } }); } },
    async readMcpConfigFile(scope, projectPath) { scopes.push([scope, projectPath]); return scoped?.(scope, projectPath) ?? { path: `/${scope}/mcp.json`, raw: '{}' }; },
    async listMcpConfigFiles() { return { items: [] }; }, spawn() { assert.fail('No CLI spawn'); }, prepareCliSpawn() { assert.fail('No CLI prepare'); },
  });
  const app = express(); app.use('/mcp', router);
  const server = await new Promise(resolve => { const listening = app.listen(0, '127.0.0.1', () => resolve(listening)); });
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return { reads, scopes, async get(suffix) { const response = await fetch(`http://127.0.0.1:${server.address().port}/mcp${suffix}`); return { status: response.status, body: await response.json() }; } };
}

test('MCP literal config/read reaches original legacy reader before scope matching', async t => {
  const f = await fixture(t); const response = await f.get('/config/read');
  assert.equal(response.status, 200); assert.equal(response.body.success, true);
  assert.equal(response.body.servers[0].name, 'original'); assert.deepEqual(response.body.servers[0].config.args, ['--fixture']);
  assert.deepEqual(f.reads, ['/fixture/home/.claude.json']); assert.deepEqual(f.scopes, []);
});

test('MCP legacy missing config retains both original fallback paths and unavailable result', async t => {
  const f = await fixture(t, { missing: true }); const response = await f.get('/config/read');
  assert.equal(response.status, 200); assert.equal(response.body.success, false); assert.deepEqual(response.body.servers, []);
  assert.deepEqual(f.reads, ['/fixture/home/.claude.json', '/fixture/home/.claude/settings.json']); assert.deepEqual(f.scopes, []);
});

test('MCP global/project scoped reads and invalid scope keep original delegation', async t => {
  const f = await fixture(t);
  for (const scope of ['global', 'project']) { const response = await f.get(`/config/${scope}?projectPath=%2Fselected`); assert.equal(response.status, 200); assert.equal(response.body.scope, scope); }
  const invalid = await f.get('/config/other'); assert.equal(invalid.status, 400);
  assert.deepEqual(f.scopes, [['global', '/selected'], ['project', '/selected']]); assert.deepEqual(f.reads, []);
});

test('MCP scoped read failure retains original error response without legacy fallback', async t => {
  const f = await fixture(t, { scoped() { throw new Error('original provider refusal'); } });
  const response = await f.get('/config/global'); assert.equal(response.status, 500); assert.equal(response.body.details, 'original provider refusal'); assert.deepEqual(f.reads, []);
});
