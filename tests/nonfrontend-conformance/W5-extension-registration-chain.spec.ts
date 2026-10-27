import assert from 'node:assert/strict';
import test from 'node:test';
import { createBuiltinRegistry } from '../../src/tool/registry/createBuiltinRegistry.js';
import { ToolRegistry, type ToolRegistration } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolDefinition } from '../../src/tool/protocol/types.js';

function extensionTool(onExecute: () => void): PilotDeckToolDefinition {
  return {
    name: 'w5_extension_probe',
    description: 'W5 extension registration probe',
    kind: 'custom',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    async execute() {
      onExecute();
      return { content: [{ type: 'text', text: 'ok' }] };
    },
  };
}

test('W5 extension unload keeps the original registration handle and borrowed project registry usable', async () => {
  const projectRegistry = createBuiltinRegistry({
    agent: false,
    webSearch: false,
    webFetch: false,
    backgroundTasks: false,
    readSkill: false,
  });
  const extensionRegistry = new ToolRegistry({ parent: projectRegistry });
  let executions = 0;
  let registration: ToolRegistration | undefined;
  try {
    registration = extensionRegistry.register(extensionTool(() => { executions++; }));
    assert.equal(registration.active, true);
    assert.equal(extensionRegistry.get('w5_extension_probe')?.name, 'w5_extension_probe');
    assert.equal(projectRegistry.get('get_current_time')?.name, 'get_current_time');

    await extensionRegistry.get('w5_extension_probe')!.execute({}, {} as never);
    assert.equal(executions, 1, 'the original extension callback is callable before unload');

    registration.dispose();
    assert.equal(registration.active, false);
    assert.equal(extensionRegistry.get('w5_extension_probe'), undefined);
    assert.equal(projectRegistry.get('get_current_time')?.name, 'get_current_time', 'borrowed project tools remain usable');

    registration.dispose();
    assert.equal(registration.active, false, 'disposing the original registration twice is idempotent');
    assert.equal(executions, 1, 'unload does not replay the old callback');
  } finally {
    extensionRegistry.dispose();
    projectRegistry.dispose();
  }
});
