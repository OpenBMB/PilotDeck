import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { AgentSessionEventRecorder } from '../../src/agent/session/AgentSessionEventRecorder.js';
import { withInvocationAccounting } from '../../src/agent/modules/llm/accountingModelInvokerPort.js';

test('native settlement lost append ACK cold restores one fact without another model send', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'settlement-'));
  const options = { projectRoot: home, pilotHome: home, sessionId: 's' };
  const identity = { sessionId: 's', turnId: 't', runId: 'r', operationId: 'o', invocationId: 'i' };
  const accounting = { invocationId: 'i', coverage: 'attempts', knownCostUsd: 0, attempts: [
    { attemptId: 'a', provider: 'fixture', model: 'none', status: 'completed', usageSource: 'unknown', costSource: 'unknown' },
  ] };
  const storage = createAgentProjectSessionStorage(options);
  const original = Object.assign(new Error('Original settlement append ACK lost'), { code: 'RESULT_UNKNOWN' });
  const append = storage.persistence.append.bind(storage.persistence);
  let sends = 0, settlements = 0, appends = 0;
  storage.persistence.append = async entry => {
    await append(entry);
    if (entry.type === 'model_invocation_settled') { appends++; throw original; }
  };
  try {
    await storage.restore();
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    const port = withInvocationAccounting({
      async prepare({ request }) { return { request }; },
      async *stream() { sends++; yield { type: 'message_end', finishReason: 'stop' }; },
      async settleInvocation() { settlements++; return accounting; },
    }, undefined, {
      record: (key, fact) => recorder.recordModelInvocationSettlement(key, fact),
      query: key => recorder.queryModelInvocationSettlement(key),
    });
    const prepared = await port.prepare({ request: { provider: 'fixture', model: 'none', messages: [] }, context: identity });
    await assert.rejects(async () => {
      for await (const event of port.stream({ prepared, context: identity })) assert.equal(event.type, 'message_end');
    }, error => error === original || error.cause === original);
    assert.deepEqual({ sends, settlements, appends }, { sends: 1, settlements: 1, appends: 1 });
  } finally { await storage.dispose(); }
  const cold = createAgentProjectSessionStorage(options);
  try {
    await cold.restore();
    const recorder = new AgentSessionEventRecorder(cold.transcript);
    assert.deepEqual(await recorder.queryModelInvocationSettlement(identity), { state: 'settled', accounting });
    await recorder.recordModelInvocationSettlement(identity, accounting);
    const rows = (await readFile(cold.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows.filter(row => row.type === 'model_invocation_settled').length, 1);
    assert.deepEqual({ sends, settlements, appends }, { sends: 1, settlements: 1, appends: 1 });
  } finally { await cold.dispose(); }
});
