import assert from 'node:assert/strict';
import test from 'node:test';
import net from 'node:net';
import { once } from 'node:events';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.js';
import type { Gateway } from '../../src/gateway/protocol/types.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};
const tick = () => new Promise(done => setImmediate(done));
async function bound<T>(promise: Promise<T>, ms = 4000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('W5 original owner drain timeout')), ms);
  })]); } finally { clearTimeout(timer); }
}
const post = (body: string) => `POST /feishu/webhook HTTP/1.1\r\nHost: localhost\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;
async function socketFor(port: number) {
  const socket = net.createConnection({ port, host: '127.0.0.1' });
  socket.on('error', () => {});
  await once(socket, 'connect');
  return socket;
}
async function rebind(port: number) {
  const server = net.createServer();
  await new Promise<void>((done, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', done); });
  await new Promise<void>((done, fail) => server.close(error => error ? fail(error) : done()));
}

test('W5 reverse-completing pipelined responses flush exact large bodies under client backpressure', async () => {
  const both = deferred(), releaseFirst = deferred(), releaseSecond = deferred();
  const firstBody = 'first-pipeline-'.repeat(800000), secondBody = 'second-pipeline-'.repeat(16000);
  let calls = 0;
  const server = await startGatewayServer({ gateway: {} as Gateway, token: 'review', port: 0,
    async feishuWebhook(_request, response, body) {
      if (++calls === 2) both.resolve();
      await (body === '1' ? releaseFirst.promise : releaseSecond.promise);
      const payload = body === '1' ? firstBody : secondBody;
      response.writeHead(200, { 'content-length': Buffer.byteLength(payload) });
      response.end(payload); return true;
    } });
  const port = Number(new URL(server.url).port), socket = await socketFor(port);
  const chunks: Buffer[] = [];
  socket.on('data', chunk => chunks.push(chunk)); socket.pause();
  const ended = new Promise<void>(done => socket.once('end', done));
  socket.write(post('1') + post('2')); await bound(both.promise);
  const closing = server.close(); let stopped = false; void closing.then(() => { stopped = true; });
  try {
    releaseSecond.resolve(); await tick();
    assert.equal(stopped, false, 'queued response cannot retire the first admitted response');
    releaseFirst.resolve();
    await new Promise(done => setTimeout(done, 40));
    assert.equal(stopped, false, 'large admitted body remains held by real socket backpressure');
    socket.resume(); await bound(ended); await bound(closing);
    let wire = Buffer.concat(chunks);
    for (const payload of [firstBody, secondBody]) {
      const headerEnd = wire.indexOf('\r\n\r\n'); assert.ok(headerEnd > 0);
      assert.match(wire.subarray(0, headerEnd).toString(), /^HTTP\/1\.1 200 /);
      const length = Number(wire.subarray(0, headerEnd).toString().match(/content-length: (\d+)/i)![1]);
      assert.equal(length, Buffer.byteLength(payload));
      assert.equal(wire.subarray(headerEnd + 4, headerEnd + 4 + length).toString(), payload);
      wire = wire.subarray(headerEnd + 4 + length);
    }
    assert.equal(wire.length, 0); assert.equal(calls, 2); await rebind(port);
  } finally { releaseFirst.resolve(); releaseSecond.resolve(); socket.destroy(); await closing; }
});

test('W5 shutdown seals later HTTP admission on an active socket while original response drains', async () => {
  const entered = deferred(), release = deferred(); let calls = 0;
  const server = await startGatewayServer({ gateway: {} as Gateway, token: 'review', port: 0,
    async feishuWebhook(_request, response) {
      calls++; entered.resolve(); await release.promise;
      response.writeHead(200, { 'content-length': 8 }); response.end('original'); return true;
    } });
  const port = Number(new URL(server.url).port), socket = await socketFor(port);
  let wire = ''; socket.on('data', chunk => { wire += chunk; });
  const ended = new Promise<void>(done => socket.once('end', done));
  socket.write(post('first')); await bound(entered.promise);
  const closing = server.close();
  try {
    socket.write(post('late')); await new Promise(done => setTimeout(done, 30));
    assert.equal(calls, 1);
    release.resolve(); await bound(ended); await bound(closing);
    assert.match(wire, /HTTP\/1\.1 200 /); assert.match(wire, /originalHTTP\/1\.1 503 /);
    assert.equal(calls, 1); assert.equal(server.close(), closing); await rebind(port);
  } finally { release.resolve(); socket.destroy(); await closing; }
});

test('W5 mixed idle and chunked-body sockets close only after admitted body completes', async () => {
  const parsed = deferred(); let calls = 0;
  const server = await startGatewayServer({ gateway: {} as Gateway, token: 'review', port: 0,
    feishuWebhook(_request, response, body) {
      calls++; assert.equal(body, 'native body'); response.end('drained'); return true;
    } });
  const port = Number(new URL(server.url).port), active = await socketFor(port), idle = await socketFor(port);
  let wire = ''; active.on('data', chunk => { wire += chunk; if (wire.includes('100 Continue')) parsed.resolve(); });
  const activeEnd = new Promise<void>(done => active.once('end', done));
  const idleClose = new Promise<void>(done => idle.once('close', () => done())); idle.resume();
  active.write('POST /feishu/webhook HTTP/1.1\r\nHost: localhost\r\nExpect: 100-continue\r\nTransfer-Encoding: chunked\r\n\r\n');
  await bound(parsed.promise); active.write('6\r\nnative\r\n');
  const closing = server.close(); let stopped = false; void closing.then(() => { stopped = true; });
  try {
    await bound(idleClose); assert.equal(stopped, false); assert.equal(calls, 0);
    active.write('5\r\n body\r\n0\r\n\r\n');
    await bound(activeEnd); await bound(closing);
    assert.match(wire, /drained/); assert.equal(calls, 1); await rebind(port);
  } finally { active.destroy(); idle.destroy(); await closing; }
});
