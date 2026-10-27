import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SopExecutionClient } from '../../src/sop/execution/SopExecutionClient.js';

async function serve(handler: (request: IncomingMessage, response: ServerResponse) => void) {
  const server = createServer(handler);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  return { endpoint: 'http://127.0.0.1:' + (server.address() as AddressInfo).port,
    async close() { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); } };
}

test('W5 2210 native SOP HTTP request preserves wire identity and distinguishes explicit rejection from malformed receipt', async () => {
  const seen: { path: string; method: string; authorization?: string; scope?: string; contentType?: string; body: string }[] = [];
  const local = await serve((request, response) => {
    let body = '';
    request.setEncoding('utf8'); request.on('data', chunk => { body += chunk; });
    request.on('end', () => {
      seen.push({ path: request.url!, method: request.method!, authorization: request.headers.authorization,
        scope: request.headers['x-sop-scope'] as string | undefined, contentType: request.headers['content-type'], body });
      response.setHeader('content-type', 'application/json');
      if (request.url === '/explicit') { response.statusCode = 409; response.end(JSON.stringify({ error: { code: 'ORIGINAL_REFUSAL', message: 'original refusal', details: { original: true } } })); }
      else if (request.url === '/fallback') { response.statusCode = 503; response.end('{}'); }
      else if (request.url === '/malformed' || request.url === '/v4/preflight' || request.url?.endsWith('/retry')) response.end('{malformed');
      else response.end(JSON.stringify({ original: true }));
    });
  });
  const client = new SopExecutionClient(local.endpoint, 'w5-fixture-token');
  const runId = 'b'.repeat(32), payload = { requestId: 'original-request', callIds: ['original-call'] };
  try {
    assert.deepEqual(await client.request('/query?offset=2', 'original-project'), { original: true });
    assert.deepEqual(await client.request('/mutation', 'original-project', payload), { original: true });
    assert.deepEqual(seen.slice(0, 2), [
      { path: '/query?offset=2', method: 'GET', authorization: 'Bearer w5-fixture-token', scope: 'original-project', contentType: 'application/json', body: '' },
      { path: '/mutation', method: 'POST', authorization: 'Bearer w5-fixture-token', scope: 'original-project', contentType: 'application/json', body: JSON.stringify(payload) },
    ]);
    await assert.rejects(client.request('/explicit', 'original-project', payload), error => {
      const value = error as Error & { code: string; details: unknown; outcome?: string };
      assert.equal(value.message, 'original refusal'); assert.equal(value.code, 'ORIGINAL_REFUSAL');
      assert.deepEqual(value.details, { original: true }); assert.equal(value.outcome, undefined); return true;
    });
    await assert.rejects(client.request('/fallback'), { message: 'SOP HTTP 503', code: 'SOP_HTTP_ERROR' });
    await assert.rejects(client.request('/malformed'), SyntaxError);
    await assert.rejects(client.request('/v4/preflight', undefined, {}), SyntaxError);
    await assert.rejects(client.request('/v4/runs/' + runId + '/retry', 'original-project', payload), error => {
      const value = error as Error & { code: string; retryability: string; retryable: boolean; outcome: string; details: unknown };
      assert.ok(value.cause instanceof SyntaxError); assert.equal(value.code, 'RESULT_UNKNOWN');
      assert.equal(value.outcome, 'result_unknown'); assert.equal(value.retryability, 'unsafe'); assert.equal(value.retryable, false);
      assert.deepEqual(value.details, { outcome: 'result_unknown', operation: 'sop_retry', operationId: 'original-request',
        requestId: 'original-request', runId, scope: 'original-project',
        recovery: { action: 'query_original_operation', requestId: 'original-request', runId } }); return true;
    });
    assert.equal(seen.length, 7); assert.deepEqual(payload, { requestId: 'original-request', callIds: ['original-call'] });
  } finally { await local.close(); }
});

test('W5 2210 native SOP HTTP held response abort retains original cause and timeout preserves unknown operation', async () => {
  let entered!: () => void;
  const received = new Promise<void>(resolve => { entered = resolve; });
  let requests = 0;
  const local = await serve((_request, response) => {
    requests++; response.writeHead(200, { 'content-type': 'application/json' }); response.flushHeaders(); entered();
  });
  try {
    const controller = new AbortController(), reason = new Error('original caller abort');
    const client = new SopExecutionClient(local.endpoint, 'fixture', undefined, 5000);
    const pending = client.request('/v4/runs', 'project', { requestId: 'original-run' }, controller.signal);
    const rejection = assert.rejects(pending, error => {
      const value = error as Error & { code: string; details: { operation: string; requestId: string } };
      assert.equal(value.code, 'RESULT_UNKNOWN'); assert.equal(value.cause, reason);
      assert.equal(value.details.operation, 'run_sop'); assert.equal(value.details.requestId, 'original-run'); return true;
    });
    await received; controller.abort(reason); await rejection;
    const short = new SopExecutionClient(local.endpoint, 'fixture', undefined, 30);
    await assert.rejects(short.request('/v4/runs', 'project', { requestId: 'original-timeout' }), error => {
      const value = error as Error & { code: string; details: { operation: string; requestId: string } };
      assert.equal(value.code, 'RESULT_UNKNOWN'); assert.equal((value.cause as Error).name, 'TimeoutError');
      assert.equal(value.details.operation, 'run_sop'); assert.equal(value.details.requestId, 'original-timeout'); return true;
    });
    assert.equal(requests, 2);
  } finally { await local.close(); }
});
