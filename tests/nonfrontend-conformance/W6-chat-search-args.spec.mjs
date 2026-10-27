import assert from 'node:assert/strict';
import test from 'node:test';
import { runChatSearchCli } from '../../dist/src/cli/commands/chatSearch.js';

test('chat search keeps explicit pilot home out of the original search query', async () => {
  let captured;
  const originalLog = console.log;
  console.log = () => {};
  try {
    await runChatSearchCli(['search', 'needle', '--pilot-home', process.env.W6_ARTIFACT_ROOT,
      '--project', '/fixture/project', '--json'], {
      async search(input) { captured = input; return { hits: [] }; },
    });
    assert.equal(captured.pilotHome, process.env.W6_ARTIFACT_ROOT);
    assert.equal(captured.projectRoot, '/fixture/project');
    assert.equal(captured.query, 'needle');
  } finally {
    console.log = originalLog;
  }
});
