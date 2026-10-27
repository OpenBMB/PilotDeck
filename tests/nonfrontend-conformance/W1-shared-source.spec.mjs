import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// Diagnostic only: retain every original assertion and change the stale alias.
const root = process.env.W1_RUNTIME_ROOT;
assert.ok(root, 'W1_RUNTIME_ROOT must identify the isolated baseline snapshot');
const original = pathToFileURL(resolve(root, 'dist/tests/composition/E-phase2-shared-entity-sink.spec.js'));
let source = await readFile(original, 'utf8');
const stale = 'host.unit.invocation+model.attempt+model.stats.producer+model.stats.source+session.commit+session.execution';
assert.ok(source.includes(stale), 'baseline fixture must contain the recorded stale alias');
source = source.replace(stale, 'runtime-live');
source = source.replace(/from (["'])(\.\.?\/[^"']+)\1/g,
  (_match, quote, relative) => `from ${quote}${new URL(relative, original).href}${quote}`);
await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
