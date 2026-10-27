import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const requireUi = createRequire(path.resolve('ui/package.json'));
const express = requireUi('express');
const listen = app => new Promise(resolve => { const server = app.listen(0, '127.0.0.1', () => resolve(server)); });
const close = server => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
async function fixture(t, { upstreamHandler } = {}) {
  const received = [];
  const upstream = await listen(http.createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const request = { body: Buffer.concat(chunks).toString(), method: req.method, url: req.url, headers: req.headers }; received.push(request);
    if (upstreamHandler) return upstreamHandler(req, res);
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(request));
  }));
  t.after(() => close(upstream));
  const source = readFileSync('ui/server/routes/plugins.js', 'utf8').replace(/^import .*?;\n/gms, '').replace('export default router;', ';router;');
  const router = runInNewContext(source, { express, path, http, Buffer, logUiServerCatch() {}, console: { error() {} },
    getPluginPort: () => upstream.address().port, getPluginsConfig: () => ({}), startPluginServer() { assert.fail('No plugin process'); } });
  const app = express(); app.use(express.json({ strict: false })); app.use('/plugins', router);
  const proxy = await listen(app); t.after(() => close(proxy));
  return { received, port: proxy.address().port, send({ body, chunked = false, method = 'POST', contentType = 'application/json' } = {}) {
    return new Promise((resolve, reject) => {
      const headers = body === undefined ? {} : { 'content-type': contentType, ...(chunked ? { 'transfer-encoding': 'chunked' } : { 'content-length': Buffer.byteLength(body) }) };
      const req = http.request({ hostname: '127.0.0.1', port: proxy.address().port, path: '/plugins/fixture/rpc/echo?original=1', method, headers }, res => {
        const chunks = []; res.on('data', chunk => chunks.push(chunk)); res.on('error', reject); res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) }));
      });
      req.on('error', reject); if (body !== undefined) req.write(body); req.end();
    });
  } };
}

test('Plugin proxy forwards parsed chunked JSON with original method path and query', async t => {
  const f = await fixture(t); const payload = { prompt: 'original', nested: { enabled: true } };
  const result = await f.send({ body: JSON.stringify(payload), chunked: true });
  assert.equal(result.status, 200); assert.equal(result.body.body, JSON.stringify(payload));
  assert.equal(result.body.method, 'POST'); assert.equal(result.body.url, '/echo?original=1');
  assert.equal(Number(result.body.headers['content-length']), Buffer.byteLength(JSON.stringify(payload)));
});

test('Plugin proxy retains fixed-length and chunked falsy primitive JSON bodies', async t => {
  const f = await fixture(t);
  for (const chunked of [false, true]) for (const value of [0, false, null, {}, []]) {
    const body = JSON.stringify(value); const result = await f.send({ body, chunked });
    assert.equal(result.status, 200); assert.equal(result.body.body, body, `chunked=${chunked} body=${body}`);
  }
});

test('Plugin proxy does not synthesize JSON body for bodyless GET or POST', async t => {
  const f = await fixture(t);
  for (const method of ['GET', 'POST']) { const result = await f.send({ method }); assert.equal(result.status, 200); assert.equal(result.body.body, ''); }
});

for (const headersSent of [false, true]) test(`Plugin proxy native downstream disconnect closes upstream headersSent=${headersSent}`, async t => {
  let entered, closed;
  const admitted = new Promise(resolve => { entered = resolve; });
  const upstreamClosed = new Promise(resolve => { closed = resolve; });
  const f = await fixture(t, { upstreamHandler(_req, res) { res.once('close', closed); if (headersSent) { res.writeHead(200); res.write('partial'); } entered(); } });
  const client = http.request({ hostname: '127.0.0.1', port: f.port, path: '/plugins/fixture/rpc/held' }, response => { response.resume(); });
  client.on('error', () => {}); client.end(); await admitted; client.destroy();
  const timer = setTimeout(() => closed(false), 1000);
  const result = await upstreamClosed; clearTimeout(timer); assert.notEqual(result, false, 'native upstream socket must close after downstream disconnect');
});
