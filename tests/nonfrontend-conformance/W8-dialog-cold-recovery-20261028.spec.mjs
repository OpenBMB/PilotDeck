import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {FileGatewayUserDialogStore} from '../../src/gateway/user-dialog/FileGatewayUserDialogStore.ts';
import {createModelRuntime} from '../../src/model/ModelRuntime.ts';
import {userDialogCommandViaGateway} from '../../ui/server/pilotdeck-bridge.js';

test('W8 dialog cold recovery preserves original request and durable receipt across process loss', async () => {
  const output = process.env.W8_ARTIFACT_ROOT;
  const root = path.join(output, 'cold-project'), directory = path.join(output, 'cold-dialog-store');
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
  const key = {projectRoot: root, pilotHome: root, sessionId: 'cold-original-session'};
  const owners = [], modelRequests = [];
  const open = () => {
    const local = createLocalGateway({projectRoot: root, pilotHome: root,
      userDialogStore: new FileGatewayUserDialogStore({directory}),
      sessionTitleProviderFactory: () => ({providerId: 'none', generate: async () => null}),
      __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async (_url, init) => {
        modelRequests.push(JSON.parse(String(init.body)));
        return new Response(JSON.stringify({choices: [{message: {role: 'assistant', content: 'Recovery context received'},
          finish_reason: 'stop'}], usage: {prompt_tokens: 10, completion_tokens: 3, total_tokens: 13}}),
        {headers: {'content-type': 'application/json'}});
      }})});
    owners.push(local); return local;
  };
  let local = open();
  try {
    const storage = await local.registry.createPersistentSessionStorageAsync(root, key.sessionId);
    const transcriptPath = storage.transcriptPath, journalPath = `${transcriptPath}.dialogs.json`;
    await storage.dispose(); await local.dispose();
    const setupPath = path.join(output, 'cold-owner-setup.json');
    fs.writeFileSync(setupPath, JSON.stringify({output, key, directory, journalPath}));
    const child = spawn(process.execPath, ['--import', 'tsx',
      fileURLToPath(new URL('./W8-dialog-cold-owner-20261028.mjs', import.meta.url)), setupPath],
    {env: process.env, stdio: ['ignore', 'pipe', 'pipe']});
    let stdout = '', stderr = '';
    child.stdout.on('data', bytes => {stdout += bytes;});
    child.stderr.on('data', bytes => {stderr += bytes;});
    const childExit = await new Promise((resolve, reject) => {
      child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));
    });
    assert.deepEqual(childExit, {code: 0, signal: null});
    const request = JSON.parse(fs.readFileSync(path.join(output, 'cold-owner-event.json'), 'utf8'));
    assert.equal(request.wait.recovery, 'next-turn-context');
    assert.equal(request.wait.scope.sessionId, key.sessionId);
    assert.equal(fs.existsSync(journalPath), true);
    const store = new FileGatewayUserDialogStore({directory});
    assert.deepEqual((await store.list(key)).map(row => row.request), [request]);
    local = open();
    const command = (type, fields = {}) => userDialogCommandViaGateway({type, sessionId: key.sessionId,
      projectKey: root, requestId: request.requestId, ...fields}, {getGateway: async () => local.gateway});
    const listed = await command('user-dialog-list');
    assert.equal(listed.dialogs.length, 1, 'journal/store duplicates must collapse to original request');
    assert.deepEqual(listed.dialogs[0].request, request);
    assert.equal(listed.dialogs[0].reason, 'gateway_restarted');
    const fields = {wait: request.wait, result: {behavior: 'answered', value: 'original cold answer'}};
    const receipt = await command('user-dialog-respond', fields);
    assert.equal(receipt.delivered, true); assert.equal(receipt.recovered, true);
    assert.deepEqual(receipt.confirmation, {id: receipt.confirmation.id, waitId: request.wait.id,
      operationId: request.wait.operationId, generation: request.wait.generation,
      level: 'durable-context', accepted: true, handoff: 'unavailable', consumption: 'unavailable'});
    assert.equal(fs.existsSync(journalPath), false);
    assert.deepEqual(await store.list(key), []);
    assert.deepEqual((await command('user-dialog-list')).dialogs, []);
    const bytes = fs.readFileSync(transcriptPath);
    const reader = await local.registry.createPersistentSessionStorageAsync(root, key.sessionId);
    let entries;
    try {entries = (await reader.persistence.load()).entries;} finally {await reader.dispose();}
    assert.deepEqual(entries.map(row => row.type), ['durable_message', 'turn_result']);
    assert.equal(entries[0].runtimeCommit.receiptId, receipt.confirmation.id);
    assert.deepEqual(entries[0].runtimeCommit.input.request, request);
    assert.deepEqual(entries[0].runtimeCommit.input.result, fields.result);
    assert.match(entries[0].message.content[0].text, /original cold answer/);
    assert.equal(entries[1].result.type, 'aborted');
    await local.dispose(); local = open();
    assert.deepEqual(await command('user-dialog-respond', fields), receipt);
    await assert.rejects(command('user-dialog-respond', {...fields, result: {behavior: 'answered', value: 'conflict'}}),
      {code: 'USER_DIALOG_RESPONSE_CONFLICT'});
    assert.deepEqual(fs.readFileSync(transcriptPath), bytes);
    assert.deepEqual(modelRequests, [], 'listing/recovery/retry must not execute a model request');
    const nextTurnEvents = [];
    for await (const event of local.gateway.submitTurn({sessionKey: key.sessionId, projectKey: root,
      workspaceCwd: root, channelKey: 'web', runId: 'cold-next-turn',
      message: 'Continue using the recovered answer', mode: 'bypassPermissions'})) nextTurnEvents.push(event);
    assert.equal(nextTurnEvents.some(event => event.type === 'error'), false, JSON.stringify(nextTurnEvents));
    assert.equal(nextTurnEvents.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(nextTurnEvents.filter(event => event.type === 'user_dialog_request').length, 0);
    assert.equal(modelRequests.length, 1);
    const recoveredMessages = modelRequests[0].messages.filter(message => message.role === 'user'
      && JSON.stringify(message.content).includes('The user answered: original cold answer'));
    assert.equal(recoveredMessages.length, 1, 'original next-turn model transport must receive recovered context exactly once');
    const afterReader = await local.registry.createPersistentSessionStorageAsync(root, key.sessionId);
    let afterEntries;
    try {afterEntries = (await afterReader.persistence.load()).entries;} finally {await afterReader.dispose();}
    assert.deepEqual(afterEntries.slice(0, 2), entries);
    assert.equal(afterEntries.filter(row => row.type === 'durable_message'
      && row.message.metadata?.purpose === `gateway_user_dialog_recovery:${request.requestId}`).length, 1);
    assert.deepEqual(await command('user-dialog-respond', fields), receipt);
    assert.equal(modelRequests.length, 1, 'late duplicate recovery answer must not start another turn');
    fs.writeFileSync(path.join(output, 'dialog-cold-recovery.json'), JSON.stringify({childExit, stdout, stderr,
      request, listed, receipt, entries, retryTranscriptUnchanged: true, modelRequests, nextTurnEvents, afterEntries,
      scope: 'Original channel child naturally exits with pending Promise; actual journal/FileStore, new createLocalGateway and Web command bridge recover durable context. Actual next-turn AgentLoop/model adapter receives context once through injected local fetch. No real provider, crash injection, owner lease expiry, old-loop resumption or browser/SDK renderer proof.'}, null, 2));
  } finally {
    for (const owner of owners) await owner.dispose();
  }
});
