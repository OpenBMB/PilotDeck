import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { readNativeInstallationOwner } from '../../src/composition/nativeApprovalSessionResolver.js';

test('Gateway without approval use does not read or create an installation owner database', async () => {
  const root = join(process.env.W6_ARTIFACT_ROOT!, 'no-approval');
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
  const originalWrite = process.stderr.write, diagnostics: string[] = [];
  process.stderr.write = function (this: NodeJS.WriteStream, chunk: string | Uint8Array, ...args: any[]) {
    diagnostics.push(String(chunk));
    return originalWrite.call(this, chunk, ...args);
  } as typeof process.stderr.write;
  let local: ReturnType<typeof createLocalGateway> | undefined;
  try {
    local = createLocalGateway({ projectRoot: root, pilotHome: root,
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' } });
    await local.ready;
    assert.equal(existsSync(join(root, 'auth.db')), false);
    assert.equal(diagnostics.some(line => line.includes('approval.installationOwner.read')), false);
  } finally { process.stderr.write = originalWrite; await local?.dispose(); }
});

test('Original owner resolver reads current authority and refuses absent, malformed and ambiguous databases', () => {
  const root = join(process.env.W6_ARTIFACT_ROOT!, 'authority');
  mkdirSync(root, { recursive: true });
  const path = join(root, 'auth.db');
  assert.equal(readNativeInstallationOwner(path), undefined);
  assert.equal(existsSync(path), false);
  const db = new DatabaseSync(path);
  try {
    db.exec('CREATE TABLE users (id INTEGER, is_active INTEGER); INSERT INTO users VALUES (1, 1)');
    assert.equal(readNativeInstallationOwner(path), '1');
    db.exec('UPDATE users SET id = 2');
    assert.equal(readNativeInstallationOwner(path), '2');
    db.exec('INSERT INTO users VALUES (3, 1)');
    assert.equal(readNativeInstallationOwner(path), undefined);
    db.exec('DROP TABLE users');
    assert.equal(readNativeInstallationOwner(path), undefined);
  } finally { db.close(); }
  assert.ok(readFileSync(path).length > 0);
});
