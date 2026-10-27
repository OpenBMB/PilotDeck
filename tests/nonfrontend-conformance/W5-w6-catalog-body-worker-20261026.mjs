import assert from 'node:assert/strict';
import { InProcessGateway } from '../../src/gateway/client/InProcessGateway.ts';

const original = InProcessGateway.prototype.commandsList;
const responses = [];
InProcessGateway.prototype.commandsList = async function(input) {
  const response = await original.call(this, input);
  const matches = response.custom.filter(item => item.name === '/demo:original');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].description, 'Original retained catalog command');
  assert.equal(matches[0].type, 'command');
  assert.equal(matches[0].metadata.source, 'plugin');
  assert.ok(response.custom.some(item => item.name === '/catalog' && item.namespace === 'project'));
  responses.push(structuredClone(response));
  return response;
};
const originalSend = process.send.bind(process);
process.send = function(value, ...args) {
  if (value?.event === 'verified') {
    assert.equal(responses.length, 1);
    assert.equal(value.w5_nonempty_exact_command_assertion, true);
    value.w5_original_catalog_response_assertion = true;
    value.w5_catalog_response = responses[0];
  }
  return originalSend(value, ...args);
};
try { await import('./W5-w6-catalog-nonempty-worker-20261026.mjs'); }
finally { InProcessGateway.prototype.commandsList = original; }
