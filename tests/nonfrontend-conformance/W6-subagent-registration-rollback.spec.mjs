import assert from 'node:assert/strict';
import test from 'node:test';
import { SessionSubagentContinuationBundle } from '../../dist/src/cli/SessionSubagentContinuationBundle.js';
import { ToolRegistry } from '../../dist/src/tool/registry/ToolRegistry.js';

test('W6 failed continuation attachment releases earlier tool registration', () => {
  const registry = new ToolRegistry();
  const original = {
    name: 'send_message', description: 'Existing caller-owned tool',
    inputSchema: { type: 'object', properties: {} }, async execute() {},
  };
  registry.register(original);
  const releases = [];
  const bundle = new SessionSubagentContinuationBundle({ runtime: {
    provider: 'W6-local',
    host: { bindParent() { return () => releases.push('parent'); } },
    manager: {
      start() { assert.fail('registration must not start a child'); },
      followup() { assert.fail('registration must not send a message'); },
      drainDescendants() { assert.fail('listener must not execute during attachment'); },
    },
  } });
  try {
    assert.throws(() => bundle.attach({
      handle: { addDisposeStartListener() { return () => releases.push('drain'); } },
      config: {}, dependencies: { tools: { registry } }, projectStorage: {},
    }), /Tool send_message is already registered/);
    assert.deepEqual(releases, ['drain', 'parent']);
    assert.equal(registry.get('send_message'), original);
    assert.equal(registry.has('subagent'), false, 'failed attachment leaves its first tool callable');
    assert.equal(registry.has('continuable_subagent'), false);
  } finally {
    registry.dispose();
  }
});
