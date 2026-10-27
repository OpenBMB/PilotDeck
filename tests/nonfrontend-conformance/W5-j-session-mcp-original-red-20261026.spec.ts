import './W6-session-mcp-sdk-inventory-20261026.spec.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

test('W5 J complete graph includes actual original session storage and native MCP selections', () => {
  const root = process.env.W6_ARTIFACT_ROOT!;
  const scene = readdirSync(root).find(name => name.startsWith('session-mcp-sdk-')); assert.ok(scene);
  const original = JSON.parse(readFileSync(join(root, scene, 'observations.json'), 'utf8'));
  writeFileSync(join(root, 'w5-system-gate.json'), JSON.stringify({ originalRows: original.rows,
    missing: original.missingGatewayBindings, enumerationSucceeded: true, completeGraphAccepted: false }, null, 2));
  assert.deepEqual(original.missingGatewayBindings, [], 'Actual session/MCP selections must be bound before complete graph acceptance');
});
