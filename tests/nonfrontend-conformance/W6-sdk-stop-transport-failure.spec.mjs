import assert from 'node:assert/strict';
import test from 'node:test';
import { createQueryWithTransport } from '../../packages/sdk/src/client.js';
import { PilotDeckMcpServerImpl } from '../../packages/sdk/src/mcp-server.js';

for (const mode of ['abort', 'timeout']) {
  test(`SDK ${mode} transport refusal preserves owned cleanup drain`, async t => {
    const borrowed = new PilotDeckMcpServerImpl({ name: 'borrowed', tools: [] });
    const first = new PilotDeckMcpServerImpl({ name: 'first', tools: [] });
    const second = new PilotDeckMcpServerImpl({ name: 'second', tools: [] });
    const originals = new Map([borrowed, first, second].map(server => [server, server.close.bind(server)]));
    const endpoint = await borrowed.start();
    let releaseRequest, enterRequest, releaseClose;
    const requestGate = new Promise(resolve => { releaseRequest = resolve; });
    const requestEntered = new Promise(resolve => { enterRequest = resolve; });
    const closeGate = new Promise(resolve => { releaseClose = resolve; });
    const events = [];
    let borrowedCloses = 0, submits = 0;
    borrowed.close = async () => { borrowedCloses++; await originals.get(borrowed)(); };
    for (const server of [first, second]) server.close = async () => {
      events.push(`${server.name}:begin`);
      if (server === second) await closeGate;
      await originals.get(server)(); events.push(`${server.name}:end`);
    };
    let deadline, timer;
    const schedule = globalThis.setTimeout;
    if (mode === 'timeout') t.mock.method(globalThis, 'setTimeout', (callback, delay, ...args) => {
      const handle = schedule(callback, delay, ...args);
      if (delay === 12345) { deadline = callback; timer = handle; }
      return handle;
    });
    const failure = new Error('original selected transport close refusal');
    const query = createQueryWithTransport('hello', {
      gatewayUrl: 'ws://127.0.0.1', mcpServers: { borrowed, first, second }, thinking: { type: 'enabled' },
      ...(mode === 'timeout' ? { loadTimeoutMs: 12345 } : {}),
    }, {
      async connect() { return { mode: 'remote', capabilities: [] }; },
      async request(method) {
        if (method === 'set_session_thinking') { enterRequest(); await requestGate; }
        return { sessionKey: 'session' };
      },
      stream() { submits++; return { async *[Symbol.asyncIterator]() {} }; },
      close() { throw failure; },
    });
    let readSettled = false, readResult;
    const reading = query.next().then(value => { readSettled = true; readResult = value; },
      error => { readSettled = true; readResult = error; });
    let stopping;
    try {
      await requestEntered;
      let stopped = false, deadlineError;
      if (mode === 'abort') stopping = query.abort().then(() => { stopped = true; }, error => { stopped = true; return error; });
      else {
        assert.equal(typeof deadline, 'function'); clearTimeout(timer);
        try { deadline(); } catch (error) { deadlineError = error; }
      }
      await new Promise(resolve => setImmediate(resolve));
      const beforeRelease = [...events];
      const stoppedEarly = stopped;
      const timeoutBeforeRelease = readSettled && readResult?.code === 'timeout';
      releaseClose();
      const stopError = await stopping;
      const disposeError = await query[Symbol.asyncDispose]().catch(error => error);
      releaseRequest(); await reading;
      assert.equal(deadlineError, undefined, 'deadline callback must retain timeout instead of throwing cleanup failure');
      assert.deepEqual(beforeRelease, ['second:begin']);
      assert.equal(stoppedEarly, false, 'abort must drain owned cleanup before rejecting');
      assert.deepEqual(events, ['second:begin', 'second:end', 'first:begin', 'first:end']);
      if (mode === 'abort') assert.equal(stopError, failure);
      else { assert.equal(timeoutBeforeRelease, true); assert.equal(readResult.code, 'timeout'); }
      assert.ok(disposeError instanceof AggregateError);
      assert.deepEqual(disposeError.errors, [failure]);
      assert.equal(first.config, undefined); assert.equal(second.config, undefined);
      assert.equal(borrowedCloses, 0); assert.equal(submits, 0);
      const response = await fetch(endpoint.url); assert.equal(response.status, 406); await response.text();
      console.log('W6_SDK_STOP_TRANSPORT_FAILURE ' + JSON.stringify({ mode, beforeRelease, events, stoppedEarly,
        timeoutBeforeRelease, borrowedCloses, submits, abortRetainsFailure: stopError === failure,
        disposalRetainsFailure: disposeError.errors[0] === failure, deadlineEscaped: deadlineError !== undefined }));
    } finally {
      clearTimeout(timer); releaseClose(); releaseRequest();
      await Promise.allSettled([stopping, reading, query[Symbol.asyncDispose]()]);
      await Promise.allSettled([...originals.values()].map(close => close()));
    }
  });
}
