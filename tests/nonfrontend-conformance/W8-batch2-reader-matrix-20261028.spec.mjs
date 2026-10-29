import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {GatewayWsClient} from '../../src/gateway/client/GatewayWsClient.ts';

test('W8 batch2 reader suffix binds remaining result and error branches through the original Web caller', async () => {
  const root = await fs.mkdtemp(path.join(process.env.TMPDIR, 'w8-b2-reader-'));
  const calls = [];
  const event = seq => ({seq, event: {type: 'assistant_text_delta', text: String(seq)}});
  const registry = {
    async accept() { assert.fail('reader must not accept'); },
    async append() { assert.fail('reader must not append'); },
    async markOrphansInterrupted() {},
    async get(input) {
      calls.push({method: 'get', input: structuredClone(input)});
      if (input.runId === 'missing') return undefined;
      if (input.runId === 'plain-error') throw new Error('original plain failure');
      return {...input, state: 'completed', revision: 7, lastSeq: 3,
        acceptedAt: '2026-10-28T00:00:00.000Z', updatedAt: '2026-10-28T00:00:01.000Z'};
    },
    async events(input) {
      calls.push({method: 'events', input: structuredClone(input)});
      if (input.runId === 'event-error') throw Object.assign(new Error('original events failure'),
        {code: 'W8_EVENTS_FAILED', details: {owner: 'selected-registry'}});
      if (input.runId === 'empty') return [];
      if (input.runId === 'discontinuous') return [event(2)];
      return [event(input.afterSeq + 1)];
    },
  };
  let local, runtime, raw;
  const cases = [];
  try {
    await fs.writeFile(path.join(root, 'pilotdeck.yaml'), [
      'schemaVersion: 1', 'agent: { model: test/test }', 'model:', '  providers:',
      '    test:', '      protocol: openai', '      url: http://127.0.0.1:1/v1',
      '      apiKey: w8-fixture', '      models:', '        test: {}', '',
    ].join('\n'));
    local = createLocalGateway({projectRoot: root, pilotHome: root, fallbackProjectRoot: root,
      runRegistry: registry, env: {PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1'}});
    await local.ready;
    runtime = await startGatewayServer({gateway: local.gateway, host: '127.0.0.1', port: 0,
      token: 'w8-private-reader-token'});
    const tokenPath = path.join(root, 'gateway.token');
    await fs.writeFile(tokenPath, 'w8-private-reader-token');
    process.env.PILOTDECK_GATEWAY_URL = runtime.wsUrl;
    process.env.PILOTDECK_GATEWAY_TOKEN_PATH = tokenPath;
    const {getPilotDeckGateway} = await import('../../ui/server/pilotdeck-bridge.js');
    const gateway = await getPilotDeckGateway();
    const ref = {sessionKey: 'web:b2-reader', projectKey: root, runId: 'contiguous'};
    const reattached = await gateway.runReattach(ref);
    assert.equal(reattached.revision, 7);
    assert.deepEqual(calls.at(-1), {method: 'get', input: ref});
    cases.push('runReattach original selected get and public record');
    assert.equal(await gateway.runGet({...ref, runId: 'missing'}), undefined);
    assert.equal(await gateway.runReattach({...ref, runId: 'missing'}), undefined);
    cases.push('runGet/runReattach missing result remains undefined');
    const input = {...ref, afterSeq: 1, limit: 500};
    assert.deepEqual(await gateway.runEvents(input), {events: [event(2)], nextSeq: 2});
    assert.deepEqual(calls.at(-1), {method: 'events', input: {...input, limit: 2}});
    cases.push('runEvents contiguous public result and selected owner limit');
    const eventCalls = () => calls.filter(call => call.method === 'events').length;
    const beforeTerminal = eventCalls();
    assert.deepEqual(await gateway.runEvents({...ref, afterSeq: 3}), {events: []});
    assert.deepEqual(await gateway.runEvents({...ref, afterSeq: 4}), {events: [], nextSeq: 3, gap: true});
    assert.equal(eventCalls(), beforeTerminal);
    cases.push('at-watermark empty and beyond-watermark gap without event access');
    for (const runId of ['empty', 'discontinuous']) {
      assert.deepEqual(await gateway.runEvents({...ref, runId, afterSeq: 0}),
        {events: [], nextSeq: 0, gap: true});
    }
    cases.push('empty and discontinuous owner results become explicit gap');
    await assert.rejects(gateway.runEvents({...ref, runId: 'missing'}),
      error => error.code === 'RUN_NOT_FOUND');
    await assert.rejects(gateway.runEvents({...ref, runId: 'event-error', afterSeq: 0}),
      error => error.code === 'W8_EVENTS_FAILED' && error.message === 'original events failure'
        && error.details.owner === 'selected-registry');
    await assert.rejects(gateway.runGet({...ref, runId: 'plain-error'}),
      error => error.code === 'gateway_request_failed' && error.message === 'original plain failure');
    cases.push('missing run, structured event error/details and plain error mapping');
    for (const [field, values, code] of [
      ['afterSeq', ['0', 0.5, Number.MAX_SAFE_INTEGER + 1], 'INVALID_RUN_CURSOR'],
      ['limit', ['1', 0.5, 501], 'INVALID_RUN_LIMIT'],
    ]) {
      for (const value of values) {
        const before = calls.length;
        await assert.rejects(gateway.runEvents({...ref, [field]: value}), error => error.code === code);
        assert.equal(calls.length, before, 'neither registry get nor events may receive invalid input');
      }
    }
    cases.push('cursor/limit wrong type, fractional and upper bound reject before both owner methods');
    raw = new GatewayWsClient({url: runtime.wsUrl, token: 'w8-private-reader-token', clientName: 'web'});
    await raw.connect();
    const beforeUnknown = calls.length;
    await assert.rejects(raw.request('w8_unknown_reader_method', {}),
      error => error.code === 'gateway_request_failed' && /Unknown gateway method/.test(error.message));
    assert.equal(calls.length, beforeUnknown);
    cases.push('unknown wire method preserves original refusal before selected registry');
    await fs.writeFile(path.join(process.env.W8_ARTIFACT_ROOT, 'reader-matrix.json'), JSON.stringify({
      cases, calls, reattached, source: 'original Web bridge -> WS -> native selected Registry',
      controlled: 'Injected registry, private config, real loopback transport, no model request',
      limits: 'Named run-reader result/error branches only; no full Gateway, schema/runtime, authentication or installed profile acceptance',
    }, null, 2));
  } finally {
    raw?.close();
    await runtime?.close();
    await local?.dispose();
    await fs.rm(root, {recursive: true, force: true});
  }
});
