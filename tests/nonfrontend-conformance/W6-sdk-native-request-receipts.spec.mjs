import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities } from '../../packages/sdk/src/index.ts';
import { readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';
import { ChainModel, createChainFixture, textResponse, toolResponse } from '../sdk/E-phase2-chain-fixture.ts';

test('W6 SDK actual write joins exact canonical requests and native tool/turn receipts', { timeout: 30000 }, async () => {
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse('write_file', { file_path: 'receipt.txt', content: 'W6 native SDK receipt\n' });
    else yield* textResponse('W6 native SDK complete');
  });
  const f = await createChainFixture('native-request-receipts', model);
  try {
    const client = f.client(), session = await client.sessions.create();
    const permissions = [], events = [];
    const query = client.query('Write receipt.txt once and retain the original native result.', {
      sessionId: session.id, tools: ['write_file'], maxTurns: 3, permissionMode: 'default',
      canUseTool(name, input, context) {
        permissions.push({ name, input, requestId: context.requestId, sessionId: context.sessionId, runId: context.runId });
        assert.equal(f.effects.writes, 0);
        return { behavior: 'allow' };
      },
    });
    for await (const event of query) events.push(event);
    const result = await query.result();
    assert.equal(result.status, 'completed');
    assert.equal(f.effects.writes, 1);
    assert.equal(await readFile(join(f.workspaces[0], 'receipt.txt'), 'utf8'), 'W6 native SDK receipt\n');
    const terminal = events.filter(event => event.type === 'result');
    assert.equal(terminal.length, 1);
    const runId = terminal[0].runId;
    const saved = await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
    assert.deepEqual(saved.diagnostics, []);
    const entries = saved.entries.filter(entry => entry.turnId === runId);
    const artifactRoot = process.env.W6_ARTIFACT_ROOT;
    mkdirSync(artifactRoot, { recursive: true });
    const evidence = { result, runId, sessionId: session.id, permissions, events, entries,
      requests: model.requests, effects: { ...f.effects } };
    writeFileSync(join(artifactRoot, 'native-request-receipts.json'), JSON.stringify(evidence, null, 2) + '\n');
    const requests = entries.filter(entry => entry.type === 'model_request');
    assert.equal(requests.length, 2); assert.equal(model.requests.length, 2);
    assert.deepEqual(requests.map(entry => entry.request), JSON.parse(JSON.stringify(model.requests)));
    const contexts = entries.filter(entry => entry.type === 'context_snapshot');
    assert.equal(contexts.length, 2);
    for (const request of requests) {
      const context = contexts.find(entry => entry.step === request.step);
      assert.ok(context); assert.ok(context.sequence < request.sequence);
    }
    const accepted = entries.filter(entry => entry.type === 'accepted_input');
    const tools = entries.filter(entry => entry.type === 'tool_result');
    const turns = entries.filter(entry => entry.type === 'turn_result');
    assert.equal(accepted.length, 1); assert.equal(tools.length, 1); assert.equal(turns.length, 1);
    assert.equal(tools[0].result.type, 'success'); assert.equal(turns[0].result.type, 'success');
    const toolEvent = events.find(event => event.type === 'tool.completed');
    assert.ok(toolEvent); assert.equal(toolEvent.toolCallId, tools[0].result.toolCallId);
    assert.equal(toolEvent.runId, runId); assert.equal(toolEvent.sessionId, session.id);
    assert.equal(permissions.length, 1); assert.ok(permissions[0].requestId);
    assert.equal(permissions[0].sessionId, session.id); assert.equal(permissions[0].runId, runId);
    const decisions = entries.filter(entry => entry.type === 'permission_completed');
    assert.equal(decisions.length, 1); assert.equal(decisions[0].decision, 'allow');
    assert.equal(decisions[0].toolCallId, toolEvent.toolCallId); assert.equal(decisions[0].sessionId, session.id);
    const continuation = requests[1].request.messages.flatMap(message => message.content).filter(block => block.type === 'tool_result');
    assert.equal(continuation.length, 1); assert.equal(continuation[0].toolCallId, toolEvent.toolCallId);
    assert.deepEqual(continuation[0].raw, tools[0].result);
    const commits = [...accepted, ...tools, ...turns];
    for (const entry of commits) {
      assert.ok(entry.runtimeCommit?.receiptId); assert.ok(entry.runtimeCommit.operationId.startsWith(runId + ':'));
    }
    assert.equal(new Set(commits.map(entry => entry.runtimeCommit.receiptId)).size, 3);
    assert.ok(accepted[0].sequence < tools[0].sequence); assert.ok(tools[0].sequence < turns[0].sequence);
    const entities = experimentalEntities(f.entityTransport());
    const turnPage = await entities.query({ projectId: f.root, sessionId: session.id, entityType: 'session.turn', limit: 1000 });
    const turnRecord = turnPage.records.find(record => record.data.entityChange.action === 'turn_result' && record.correlation.turnId === runId);
    assert.ok(turnRecord); assert.equal(turnRecord.data.entityChange.receiptId, turns[0].runtimeCommit.receiptId);
    assert.equal(turnRecord.data.entityChange.afterRevision, turns[0].sequence);
    assert.equal(turnRecord.correlation.operationId, turns[0].runtimeCommit.operationId);
    evidence.turnPage = turnPage;
    evidence.exactRequestEquality = true;
    evidence.receipts = commits.map(entry => ({ type: entry.type, entryId: entry.entryId, sequence: entry.sequence, ...entry.runtimeCommit }));
    writeFileSync(join(artifactRoot, 'native-request-receipts.json'), JSON.stringify(evidence, null, 2) + '\n');
    await query.close(); await client.sessions.close(session.id);
    assert.equal(f.effects.writes, 1); assert.equal(model.requests.length, 2);
  } finally { await f.dispose(); }
});
