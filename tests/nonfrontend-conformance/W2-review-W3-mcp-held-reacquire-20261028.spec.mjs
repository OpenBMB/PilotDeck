import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { ProjectMcpRuntimeProvider } from '../../src/mcp/runtime/ProjectMcpRuntimeProvider.js';

for (const fails of [false, true]) {
  test(`W2 held MCP stop keeps release and global disposal pending: fails=${fails}`, async () => {
    const root = await mkdtemp(join(tmpdir(), 'w2-mcp-held-'));
    let enterStop;
    const entered = new Promise(resolve => { enterStop = resolve; });
    let finishStop;
    let rejectStop;
    const stopped = new Promise((resolve, reject) => { finishStop = resolve; rejectStop = reject; });
    const original = new Error('original controlled stop rejection');
    let creates = 0;
    let stops = 0;
    const provider = new ProjectMcpRuntimeProvider({
      projectRoot: root, pilotHome: join(root, 'home'),
      createRuntime: () => {
        creates++;
        return {
          start: async () => [], listAllTools: async () => [],
          callTool: async () => ({ content: [] }), getServerInfo: () => undefined,
          stop() { stops++; enterStop(); return stopped; },
        };
      },
    });
    const settled = { release: false, acquire: false, dispose: false };
    const observe = (promise, key) => promise.then(
      value => { settled[key] = true; return { value }; },
      error => { settled[key] = true; return { error }; },
    );
    let disposal;
    try {
      const specs = { held: { url: 'http://127.0.0.1:1/no-connection' } };
      const lease = await provider.acquireSharedRuntime(specs);
      const release = lease.release();
      const released = observe(release, 'release');
      await entered;
      const acquired = observe(provider.acquireSharedRuntime(specs), 'acquire');
      disposal = provider.dispose();
      const disposed = observe(disposal, 'dispose');
      await setImmediate();
      assert.deepEqual(settled, { release: false, acquire: false, dispose: false });
      assert.equal(lease.release(), release);
      assert.equal(provider.dispose(), disposal);
      assert.equal(provider.state, 'draining');
      assert.equal(creates, 1);
      assert.equal(stops, 1);
      if (fails) rejectStop(original);
      else finishStop();
      const results = await Promise.all([released, acquired, disposed]);
      if (fails) {
        for (const result of results) assert.equal(result.error, original);
        assert.equal(provider.state, 'draining');
      } else {
        assert.deepEqual(results[0], { value: undefined });
        assert.deepEqual(results[2], { value: undefined });
        assert.match(results[1].error?.message ?? '', /provider is (draining|disposed)/);
        assert.equal(provider.state, 'disposed');
      }
      assert.deepEqual(settled, { release: true, acquire: true, dispose: true });
      assert.equal(creates, 1);
      assert.equal(stops, 1);
    } finally {
      finishStop();
      await (disposal ?? provider.dispose()).catch(() => {});
      await rm(root, { recursive: true, force: true });
    }
  });
}
