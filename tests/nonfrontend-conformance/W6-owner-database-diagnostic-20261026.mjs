import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';

const root = path.join(process.env.W6_ARTIFACT_ROOT, 'diagnostic');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
  extension: { builtinPluginsEnabled: { funasr: false } },
  model: { providers: { fixture: { protocol: 'openai', url: 'http://127.0.0.1:1', apiKey: 'fixture', models: { none: {} } } } } }));
const warnings = [], original = process.stderr.write;
process.stderr.write = function (value, ...args) {
  if (String(value).includes('approval.installationOwner.read')) warnings.push({ diagnostic: String(value), stack: new Error('owner-read caller').stack });
  return original.call(this, value, ...args);
};
let local;
try {
  local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1' } });
  await local.ready;
} finally { await local?.dispose(); process.stderr.write = original; }
let nativeError;
try { new DatabaseSync(path.join(root, 'auth.db'), { readOnly: true }).close(); }
catch (error) { nativeError = { name: error.name, code: error.code, message: error.message, errcode: error.errcode, errstr: error.errstr, stack: error.stack }; }
assert.equal(fs.existsSync(path.join(root, 'auth.db')), false);
assert.equal(warnings.length, 1);
assert.equal(nativeError?.code, 'ERR_SQLITE_ERROR');
fs.writeFileSync(path.join(process.env.W6_ARTIFACT_ROOT, 'diagnostic.json'), JSON.stringify({ warnings, nativeError,
  authDatabaseExists: false, credentialsRead: false, providerRequests: 0 }, null, 2));
console.log(JSON.stringify({ warningReproduced: true, nativeCode: nativeError.code, nativeMessage: nativeError.message, credentialsRead: false, providerRequests: 0 }));
