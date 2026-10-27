import assert from 'node:assert/strict';
import test from 'node:test';
import { SessionMcpRuntimeRegistry } from '../../src/mcp/runtime/SessionMcpRuntimeRegistry.js';

test('W5 current MCP registry retains failed ownership while draining successful siblings and caches original failure', async t => {
  for (const failure of [new Error('original-mcp-stop-refusal'), undefined]) {
    const registry = new SessionMcpRuntimeRegistry();
    let failedStops = 0, siblingStops = 0, release!: () => void, enter!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const entered = new Promise<void>(resolve => { enter = resolve; });
    const failed = registry.register('shared-session', { async stop() { failedStops++; throw failure; } });
    const sibling = registry.register('shared-session', { async stop() { siblingStops++; enter(); await held; } });
    let rejected = false, caught: unknown;
    try { await failed.dispose(); } catch (error) { rejected = true; caught = error; }
    assert.equal(rejected, true); assert.equal(caught, failure);
    assert.equal(registry.size, 2);
    const first = registry.dispose(), observed = first.then(
      () => ({ rejected: false, error: undefined as unknown }),
      error => ({ rejected: true, error: error as unknown }),
    );
    let settled = false;
    void observed.then(() => { settled = true; });
    try {
      await entered;
      assert.equal(registry.state, 'draining'); assert.equal(settled, false);
      assert.equal(registry.dispose(), first);
      assert.throws(() => registry.register('late', { async stop() { assert.fail('No late runtime admitted'); } }), /registry is draining/);
      release();
      const result = await observed;
      assert.equal(result.rejected, true); assert.equal(result.error, failure);
      assert.equal(registry.state, 'draining'); assert.equal(registry.size, 1);
      assert.equal(registry.dispose(), first);
      const repeated = await registry.dispose().then(() => ({ rejected: false, error: undefined as unknown }),
        error => ({ rejected: true, error: error as unknown }));
      assert.equal(repeated.rejected, true); assert.equal(repeated.error, failure);
      await sibling.dispose();
      let failedAgain = false;
      try { await failed.dispose(); } catch (error) { failedAgain = true; assert.equal(error, failure); }
      assert.equal(failedAgain, true);
      assert.equal(failedStops, 1); assert.equal(siblingStops, 1); assert.equal(registry.size, 1);
      assert.throws(() => registry.register('later', { async stop() {} }), /registry is draining/);
      t.diagnostic(JSON.stringify({ reason: failure instanceof Error ? 'Error' : 'undefined',
        state: registry.state, retained: registry.size, failedStops, siblingStops, repeatedFailureCached: true }));
    } finally { release(); await observed; }
  }
});
