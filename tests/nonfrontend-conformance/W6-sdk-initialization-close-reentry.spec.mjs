import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';
import { PilotDeckError } from '../../packages/sdk/src/types.js';

test('SDK initialization failure publishes rollback before signal disposal reentry', async () => {
  const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
  const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
  const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
  const originals = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
  const endpoint = await borrowed.start();
  let release, enterClose;
  const gate = new Promise(resolve => { release = resolve; });
  const closing = new Promise(resolve => { enterClose = resolve; });
  const events = [];
  let borrowedCloses = 0, transportCloses = 0, submits = 0;
  borrowed.close = async () => { borrowedCloses++; await originals.get(borrowed)(); };
  for (const server of [first, second]) server.close = async () => {
    events.push(`${server.name}:begin`);
    if (server === second) { enterClose(); await gate; }
    await originals.get(server)(); events.push(`${server.name}:end`);
  };
  const controller = new AbortController();
  const primary = new PilotDeckError({ code: 'validation_error', message: 'original thinking refusal' });
  const query = createQueryWithTransport('hello', {
    gatewayUrl: 'ws://127.0.0.1', abortController: controller,
    mcpServers: { borrowed, first, second }, thinking: { type: 'enabled' },
  }, {
    async connect() { return { mode: 'remote', capabilities: [] }; },
    async request(method) {
      if (method === 'set_session_thinking') throw primary;
      return { sessionKey: 'session' };
    },
    stream() { submits++; return { async *[Symbol.asyncIterator]() {} }; },
    close() { transportCloses++; events.push('transport:end'); },
  });
  let reentrantDisposal, observerSettled = false;
  controller.signal.addEventListener('abort', () => {
    reentrantDisposal = query[Symbol.asyncDispose]().then(() => { observerSettled = true; });
  }, { once: true });
  let readSettled = false, repeatedSettled = false;
  const reading = query.next().then(value => { readSettled = true; return value; },
    error => { readSettled = true; return error; });
  let repeatedDisposal;
  try {
    await closing;
    repeatedDisposal = query[Symbol.asyncDispose]().then(() => { repeatedSettled = true; });
    await new Promise(resolve => setImmediate(resolve));
    const beforeRelease = [...events];
    const settledBeforeRelease = { read: readSettled, observer: observerSettled, repeated: repeatedSettled };
    release();
    const error = await reading;
    await Promise.all([reentrantDisposal, repeatedDisposal]);
    assert.deepEqual(settledBeforeRelease, { read: false, observer: false, repeated: false });
    assert.deepEqual(beforeRelease, ['second:begin']);
    assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end', 'transport:end']);
    assert.equal(error, primary);
    assert.equal((await query.result()).error, primary);
    assert.equal(first.config, undefined); assert.equal(second.config, undefined);
    assert.equal(transportCloses, 1); assert.equal(borrowedCloses, 0); assert.equal(submits, 0);
    const response = await fetch(endpoint.url); assert.equal(response.status, 406); await response.text();
    console.log('W6_SDK_INITIALIZATION_CLOSE_REENTRY ' + JSON.stringify({ beforeRelease, settledBeforeRelease,
      events, transportCloses, borrowedCloses, submits, primaryPreserved: error === primary }));
  } finally {
    release();
    await Promise.allSettled([reading, reentrantDisposal, repeatedDisposal, query[Symbol.asyncDispose]()]);
    await Promise.allSettled([...originals.values()].map(close => close()));
  }
});
