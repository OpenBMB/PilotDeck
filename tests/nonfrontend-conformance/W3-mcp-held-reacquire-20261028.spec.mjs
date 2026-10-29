import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { ProjectMcpRuntimeProvider } from '../../src/mcp/runtime/ProjectMcpRuntimeProvider.js';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

for (const outcome of ['failure', 'success']) {
  test(`W3 held project MCP stop ${outcome} settles waiting reacquire with concurrent global disposal`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w3-mcp-held-'));
    const entered = deferred();
    const stop = deferred();
    const originalFailure = new Error('original held MCP stop failed');
    let creates = 0;
    let stops = 0;
    const runtime = {
      start: async () => [], listAllTools: async () => [], getServerInfo: () => undefined,
      callTool: async () => ({ content: [] }),
      stop: () => { stops++; entered.resolve(); return stop.promise; },
    };
    const provider = new ProjectMcpRuntimeProvider({
      projectRoot: root, pilotHome: join(root, 'home'),
      createRuntime: () => { creates++; return runtime; },
    });
    let dispose;
    try {
      const servers = { fixture: { url: 'http://127.0.0.1:1/not-connected' } };
      const lease = await provider.acquireSharedRuntime(servers);
      const release = lease.release();
      assert.equal(lease.release(), release);
      const releaseResult = release.then(() => ({ ok: true }), error => ({ error }));
      await entered.promise;
      let reacquireSettled = false;
      const reacquire = provider.acquireSharedRuntime(servers).then(
        value => { reacquireSettled = true; return { value }; },
        error => { reacquireSettled = true; return { error }; },
      );
      dispose = provider.dispose();
      const disposalResult = dispose.then(() => ({ ok: true }), error => ({ error }));
      assert.equal(provider.dispose(), dispose);
      assert.equal(provider.state, 'draining');
      await setImmediate();
      assert.equal(reacquireSettled, false);
      assert.equal(creates, 1);
      assert.equal(stops, 1);
      assert.ok(provider.getModuleAssemblySnapshot().bindings.some(binding => binding.value === runtime));
      if (outcome === 'failure') stop.reject(originalFailure);
      else stop.resolve();
      const [released, acquired, disposed] = await Promise.all([releaseResult, reacquire, disposalResult]);
      if (outcome === 'failure') {
        assert.equal(released.error, originalFailure);
        assert.equal(acquired.error, originalFailure);
        assert.equal(disposed.error, originalFailure);
        assert.equal(provider.state, 'draining');
        assert.ok(provider.getModuleAssemblySnapshot().bindings.some(binding => binding.value === runtime));
      } else {
        assert.deepEqual(released, { ok: true });
        assert.deepEqual(disposed, { ok: true });
        assert.match(acquired.error?.message ?? '', /provider is (draining|disposed)/);
        assert.equal(provider.state, 'disposed');
        assert.equal(provider.getModuleAssemblySnapshot().bindings.length, 0);
      }
      assert.equal('value' in acquired, false);
      assert.equal(lease.release(), release);
      assert.equal(provider.dispose(), dispose);
      await assert.rejects(provider.acquireSharedRuntime(servers), /provider is (draining|disposed)/);
      assert.equal(creates, 1);
      assert.equal(stops, 1);
    } finally {
      stop.resolve();
      await (dispose ?? provider.dispose()).catch(() => {});
      await rm(root, { recursive: true, force: true });
    }
  });
}
