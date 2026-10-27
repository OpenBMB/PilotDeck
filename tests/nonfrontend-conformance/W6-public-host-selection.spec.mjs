import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { createRuntimeHostCapabilityProvider } from '../../src/composition/publicHostRuntimeAdapter.ts';
import { handlePublicHostHttpRequest } from '../../src/composition/publicHostHttpTransport.ts';

const principal = { pilotDeckUserId: 'user', tenantId: 'tenant', actorUserId: 'actor' };
const selection = () => ({ profile: { id: 'original', defaultSelection: { provider: 'original', model: 'original' } },
  model: { catalog: async input => ({ data: [input.profileId] }) },
  tools: { list: async input => [input.profileId], test: async input => ({ context: input.context }) },
  skills: {}, context: { forTool: () => ({ owner: 'original' }) } });

async function withHost(run) {
  let provider;
  const failures = [];
  const server = createServer((req, res) => {
    void handlePublicHostHttpRequest(req, res, { token: 'selection-test', resolve: () => provider })
      .catch(error => { failures.push(error); res.destroy(); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = async (selected, operation, input = {}) => {
    provider = selected;
    const response = await fetch(origin + '/api/module-host/call', { method: 'POST',
      headers: { authorization: 'Bearer selection-test', 'content-type': 'application/json' },
      body: JSON.stringify({ principal, operation, input }) });
    return { status: response.status, body: await response.json() };
  };
  try { await run(post); assert.deepEqual(failures, []); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}

test('public-host HTTP old provider retains validated method and profile while cold provider selects replacement', async () => {
  const selected = selection(); const old = createRuntimeHostCapabilityProvider(selected);
  selected.profile.id = 'replacement'; selected.profile.defaultSelection.provider = 'replacement';
  selected.profile.defaultSelection.model = 'replacement';
  selected.model.catalog = async input => ({ data: ['replacement-method', input.profileId] });
  selected.tools.list = async input => ['replacement-method', input.profileId];
  const next = createRuntimeHostCapabilityProvider(selected);
  await withHost(async post => {
    const oldCatalog = await post(old, 'list_model_catalog'); const nextCatalog = await post(next, 'list_model_catalog');
    assert.deepEqual(oldCatalog, { status: 200, body: { data: ['original'],
      defaultSelection: { provider: 'original', model: 'original' } } });
    assert.deepEqual(nextCatalog, { status: 200, body: { data: ['replacement-method', 'replacement'],
      defaultSelection: { provider: 'replacement', model: 'replacement' } } });
    assert.deepEqual(await post(old, 'list_tools'), { status: 200, body: { data: ['original'] } });
    console.log('W6_PUBLIC_SELECTION_PROFILE ' + JSON.stringify({ oldCatalog, nextCatalog }));
  });
});

test('public-host HTTP tool context retains original selected owner after context method replacement', async () => {
  const selected = selection(); const old = createRuntimeHostCapabilityProvider(selected);
  selected.context.forTool = () => ({ owner: 'replacement' });
  const next = createRuntimeHostCapabilityProvider(selected);
  await withHost(async post => {
    const input = { toolId: 'tool', body: {} };
    const before = await post(old, 'test_tool', input); const after = await post(next, 'test_tool', input);
    assert.deepEqual(before, { status: 200, body: { context: { owner: 'original' } } });
    assert.deepEqual(after, { status: 200, body: { context: { owner: 'replacement' } } });
    console.log('W6_PUBLIC_SELECTION_CONTEXT ' + JSON.stringify({ before, after }));
  });
});

test('public-host selected capability inventory cannot acquire or lose methods through caller selection mutation', async () => {
  const selected = selection(); const old = createRuntimeHostCapabilityProvider(selected);
  const operations = [...old.operations]; let newCalls = 0;
  selected.file = { parse: async () => { newCalls++; return { parsed: true }; } };
  delete selected.tools.list;
  const next = createRuntimeHostCapabilityProvider(selected);
  const options = { principal };
  const unavailable = await old.call('file_parse', { filename: 'input', content_base64: 'YQ==' }, options);
  assert.deepEqual(unavailable, { status: 503, body: { code: 'PUBLIC_HOST_PORT_UNAVAILABLE', operation: 'file_parse',
    port: 'file.parse', message: 'Selected runtime has no file.parse capability.' } });
  assert.equal(newCalls, 0); assert.deepEqual(old.operations, operations);
  await withHost(async post => {
    assert.deepEqual(await post(old, 'list_tools'), { status: 200, body: { data: ['original'] } });
    assert.equal((await post(old, 'file_parse', { filename: 'input', content_base64: 'YQ==' })).status, 409);
    assert.deepEqual(await post(next, 'file_parse', { filename: 'input', content_base64: 'YQ==' }),
      { status: 200, body: { parsed: true } });
    assert.equal((await post(next, 'list_tools')).status, 409); assert.equal(newCalls, 1);
    console.log('W6_PUBLIC_SELECTION_INVENTORY ' + JSON.stringify({ operations, next: next.operations,
      unavailable, newCalls }));
  });
});
