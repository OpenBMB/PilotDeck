import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const entry = process.env.W6_INSTALLED_ENTRY;
const sdk = await import(pathToFileURL(entry));
let unsupportedRequests = 0;
const unsupported = { async connect() { return { mode: 'remote', capabilities: ['entities_query'] }; },
  async request() { unsupportedRequests++; throw new Error('unexpected request'); } };
await assert.rejects(sdk.experimentalEntities(unsupported).query({ projectId: 'p', sessionId: 's' }), { code: 'CAPABILITY_UNAVAILABLE' });
await assert.rejects(sdk.experimentalExecutionEntities(unsupported).query('s'), { code: 'CAPABILITY_UNAVAILABLE' });
assert.equal(unsupportedRequests, 0);
fs.writeFileSync(process.env.W6_ARTIFACT_ROOT + '/observations.json', JSON.stringify({
  installedEntry: entry, unsupportedRequests, originalAssertions: 'W6-remediation-sdk-public-installed.spec.mjs generated consumer lines93-98',
  capabilityUnavailable: true, nativeFallback: false,
}, null, 2) + '\n');
