import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

function fixture(env = {}) {
  const installed = []; const logs = [];
  const source = readFileSync('ui/server/utils/proxy.js', 'utf8').replace(/^import .*?;\n/gms, '').replaceAll('export ', '');
  const api = runInNewContext(`${source}\n;({installGlobalProxy, reinstallGlobalProxy, getGlobalProxyStateForTesting})`, {
    Agent: class { constructor(options) { this.options = options; } },
    EnvHttpProxyAgent: class { constructor(options) { this.options = options; } },
    setGlobalDispatcher(agent) { installed.push(agent); }, process: { env },
    console: { log(...args) { logs.push(args); }, warn(...args) { logs.push(args); } }, logUiServerCatch() {},
  });
  return { api, installed, env };
}

test('Proxy same URL with changed extra bypass publishes original effective exclusion list', () => {
  const f = fixture();
  assert.equal(f.api.installGlobalProxy('http://proxy:8080', 'first.internal'), 'http://proxy:8080');
  assert.equal(f.api.installGlobalProxy('http://proxy:8080', 'second.internal'), 'http://proxy:8080');
  assert.equal(f.installed.length, 2);
  assert.equal(f.installed[1].options.noProxy, 'second.internal,127.0.0.1,localhost');
  assert.equal(f.api.getGlobalProxyStateForTesting().noProxy, 'second.internal,127.0.0.1,localhost');
});

test('Proxy same URL observes changed existing environment exclusions', () => {
  const f = fixture({ NO_PROXY: 'first.internal', HTTPS_PROXY: 'http://proxy:8080' });
  f.api.installGlobalProxy(); f.env.NO_PROXY = 'second.internal';
  assert.equal(f.api.installGlobalProxy(), 'http://proxy:8080');
  assert.equal(f.installed.length, 2);
  assert.equal(f.installed[1].options.noProxy, 'second.internal,127.0.0.1,localhost');
});

test('Proxy removing extra bypass updates original same-URL dispatcher', () => {
  const f = fixture(); f.api.installGlobalProxy('http://proxy:8080', 'first.internal');
  assert.equal(f.api.installGlobalProxy('http://proxy:8080'), 'http://proxy:8080');
  assert.equal(f.installed.length, 2); assert.equal(f.installed[1].options.noProxy, '127.0.0.1,localhost');
});

test('Proxy original identical reuse, environment precedence, loopback and direct controls', () => {
  const f = fixture({ HTTPS_PROXY: 'http://env-proxy:8080', NO_PROXY: 'env.internal' });
  assert.equal(f.api.installGlobalProxy(undefined, 'extra.internal'), 'http://env-proxy:8080');
  assert.equal(f.installed[0].options.noProxy, 'env.internal,extra.internal,127.0.0.1,localhost');
  assert.equal(f.api.installGlobalProxy(undefined, 'extra.internal'), undefined); assert.equal(f.installed.length, 1);
  assert.equal(f.api.installGlobalProxy('http://config-proxy:8080', 'changed.internal'), undefined); assert.equal(f.installed.length, 1);
  assert.equal(f.api.reinstallGlobalProxy('http://config-proxy:8080', 'changed.internal'), 'http://config-proxy:8080');
  assert.equal(f.installed[1].options.noProxy, 'env.internal,changed.internal,127.0.0.1,localhost');
  assert.equal(f.installed[1].options.headersTimeout, 600000); assert.equal(f.installed[1].options.bodyTimeout, 600000);
  assert.equal(f.api.installGlobalProxy('http://config-proxy:8080', 'changed.internal'), undefined);
  f.api.reinstallGlobalProxy(undefined); assert.equal(f.api.getGlobalProxyStateForTesting().mode, 'direct'); assert.equal(f.installed.length, 3);
});
