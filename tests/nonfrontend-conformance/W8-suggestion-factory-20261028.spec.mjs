import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {createModelRuntime} from '../../src/model/ModelRuntime.ts';
import {gatewayEventToFrames} from '../../ui/server/pilotdeck-bridge.js';

test('W8 suggestion original factory opt-in generates transient guidance through bound model port', async () => {
  const output = process.env.W8_ARTIFACT_ROOT, root = path.join(output, 'suggestion-project');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 8192, maxOutputTokens: 1024 }
extension: { builtinPluginsEnabled: { funasr: false } }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models:
        test:
          capabilities: { supportsStreaming: false, supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
`);
  const requests = [];
  const local = createLocalGateway({projectRoot: root, pilotHome: root,
    sessionTitleProviderFactory: () => ({providerId: 'none', generate: async () => null}),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async (_url, init) => {
      const request = JSON.parse(String(init.body));
      const suggestion = request.messages.some(message => message.role === 'system'
        && JSON.stringify(message.content).includes('Suggest the single most useful next message'));
      requests.push({suggestion, request});
      return new Response(JSON.stringify({choices: [{message: {role: 'assistant',
        content: suggestion ? 'Inspect the completed local change' : 'The local implementation is complete.'}, finish_reason: 'stop'}],
      usage: {prompt_tokens: 10, completion_tokens: 5, total_tokens: 15}}), {headers: {'content-type': 'application/json'}});
    }})});
  const phases = [];
  try {
    for (const enabled of [false, true]) {
      const sessionId = `suggestion-original-${enabled ? 'enabled' : 'default'}`;
      const events = [], before = requests.length;
      for await (const event of local.gateway.submitTurn({sessionKey: sessionId, projectKey: root, workspaceCwd: root,
        channelKey: 'web', runId: `suggestion-run-${enabled}`, message: 'Complete the local implementation',
        mode: 'bypassPermissions', ...(enabled ? {sdkSessionConfig: {promptSuggestions: true}} : {})})) events.push(event);
      assert.equal(events.some(event => event.type === 'error'), false, JSON.stringify(events));
      assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
      assert.equal(events.find(event => event.type === 'turn_completed').resultType, 'success');
      const suggestionEvents = events.filter(event => event.type === 'prompt_suggestion');
      assert.equal(suggestionEvents.length, enabled ? 1 : 0);
      const calls = requests.slice(before);
      assert.equal(calls.filter(call => call.suggestion).length, enabled ? 1 : 0);
      assert.equal(calls.filter(call => !call.suggestion).length, 1);
      const frames = events.flatMap(event => gatewayEventToFrames(event, sessionId, 'pilotdeck'));
      if (enabled) {
        assert.equal(suggestionEvents[0].suggestion, 'Inspect the completed local change');
        const frame = frames.find(row => row.type === 'prompt-suggestion');
        assert.equal(frame.suggestion, suggestionEvents[0].suggestion);
        assert.equal(frame.runId, 'suggestion-run-true');
        assert.equal(frames.some(row => row.kind === 'text' && row.content === frame.suggestion), false);
      }
      const storage = await local.registry.createPersistentSessionStorageAsync(root, sessionId);
      let entries;
      try {entries = (await storage.persistence.load()).entries;} finally {await storage.dispose();}
      assert.equal(entries.filter(entry => entry.type === 'turn_result').length, 1);
      assert.equal(JSON.stringify(entries).includes('Inspect the completed local change'), false,
        'UI guidance cannot become a durable conversation fact');
      phases.push({enabled, sessionId, events, calls, frames, entries});
    }
    fs.writeFileSync(path.join(output, 'suggestion-factory.json'), JSON.stringify({phases,
      scope: 'Original createLocalGateway/ProjectSessionFactory/stdio AgentLoop and bound auxiliary model port, injected local model fetch and original Web mapper. No external provider or browser consumer.'}, null, 2));
  } finally {await local.dispose();}
});
