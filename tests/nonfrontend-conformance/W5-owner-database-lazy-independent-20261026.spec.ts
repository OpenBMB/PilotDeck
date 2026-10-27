import assert from 'node:assert/strict';
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createServer } from 'node:http';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';

test('W5 actual approval access reads current original owner and refuses missing malformed ambiguous or invalid credentials', async () => {
  const root = join(process.env.W5_ARTIFACT_ROOT!, 'actual-approval'); mkdirSync(root, { recursive: true });
  let network = 0;
  const trap = createServer((_req, res) => { network++; res.writeHead(503); res.end(); });
  await new Promise<void>(resolve => trap.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${(trap.address() as import('node:net').AddressInfo).port}`;
  writeFileSync(join(root, 'pilotdeck.yaml'), JSON.stringify({ schemaVersion: 1, agent: { model: 'fixture/none' },
    router: { enabled: false, stats: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    model: { providers: { fixture: { protocol: 'openai', url: endpoint, apiKey: 'fixture', models: { none: {} } } } },
    modules: { sop: { enabled: true, hostAdapter: 'pilotdeck', implementationId: 'portable-sop',
      contract: 'sop.lifecycle/v3', transport: 'sop-http-v3', endpoint, defaultSopId: 'fixture' } } }));
  const originalPrepare = DatabaseSync.prototype.prepare, originalWrite = process.stderr.write;
  const ownerRows: string[][] = [], diagnostics: string[] = [];
  DatabaseSync.prototype.prepare = function (sql: string) {
    const statement = originalPrepare.call(this, sql);
    if (sql === 'SELECT id FROM users WHERE is_active = 1') {
      const originalAll = statement.all;
      statement.all = function (this: typeof statement, ...args: any[]) {
        const rows = Reflect.apply(originalAll, this, args); ownerRows.push(rows.map((row: Record<string, unknown>) => String(row.id))); return rows;
      } as typeof statement.all;
    }
    return statement;
  };
  process.stderr.write = function (this: NodeJS.WriteStream, chunk: string | Uint8Array, ...args: any[]) {
    diagnostics.push(String(chunk)); return originalWrite.call(this, chunk, ...args);
  } as typeof process.stderr.write;
  let local: ReturnType<typeof createLocalGateway> | undefined, db: DatabaseSync | undefined;
  const databasePath = join(root, 'auth.db');
  const phases: object[] = [];
  try {
    local = createLocalGateway({ projectRoot: root, fallbackProjectRoot: root, pilotHome: root,
      env: { PILOT_HOME: root, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' } });
    await local.ready;
    assert.deepEqual(ownerRows, []); assert.equal(existsSync(databasePath), false);
    assert.equal(diagnostics.filter(line => line.includes('approval.installationOwner.read')).length, 0);
    const input = { sessionKey: 'missing-session', projectKey: root, approverAuthorization: 'Bearer invalid-fixture-token' };
    const status = async (code: string) => {
      await assert.rejects(local!.gateway.sopStatus!(input), (error: any) => error.code === code);
      phases.push({ code, rows: ownerRows.at(-1), ownerReadWarnings: diagnostics.filter(line => line.includes('approval.installationOwner.read')).length });
    };
    await status('APPROVAL_BINDING_UNAVAILABLE');
    assert.equal(existsSync(databasePath), false, 'Approval refusal does not create authority');
    assert.equal(diagnostics.filter(line => line.includes('approval.installationOwner.read')).length, 1,
      'Actual access still reports the original missing-database failure');
    db = new DatabaseSync(databasePath);
    db.exec('CREATE TABLE users (id INTEGER, is_active INTEGER); INSERT INTO users VALUES (1,1)');
    await status('APPROVAL_AUTH_REJECTED'); assert.deepEqual(ownerRows.at(-1), ['1']);
    db.exec('UPDATE users SET id=2');
    await status('APPROVAL_AUTH_REJECTED'); assert.deepEqual(ownerRows.at(-1), ['2']);
    db.exec('INSERT INTO users VALUES (3,1)');
    await status('APPROVAL_BINDING_UNAVAILABLE'); assert.deepEqual(ownerRows.at(-1), ['2', '3']);
    db.exec('UPDATE users SET is_active=0');
    await status('APPROVAL_BINDING_UNAVAILABLE'); assert.deepEqual(ownerRows.at(-1), []);
    db.exec('DROP TABLE users');
    await status('APPROVAL_BINDING_UNAVAILABLE');
    const resume = { ...input, source: 'human' as const, requestId: 'request', waitId: 'wait', message: 'resume', expectedRevision: 0 };
    await assert.rejects(local.gateway.resumeSop!(resume), (error: any) => error.code === 'APPROVAL_BINDING_UNAVAILABLE');
    assert.equal(diagnostics.filter(line => line.includes('approval.installationOwner.read')).length, 3);
    assert.equal(network, 0, 'Refused approval does not reach SOP/model transport');
    assert.ok(readFileSync(databasePath).length > 0);
    writeFileSync(join(root, 'observations.json'), JSON.stringify({ phases, ownerRows,
      warnings: diagnostics.filter(line => line.includes('approval.installationOwner.read')), network,
      actualGatewayStatus: true, actualGatewayHumanResume: true, authorizationSuccessProven: false,
      authorityDatabase: 'Test-owned original native SQLite path/schema; no copied production authority or bypass callback' }, null, 2));
  } finally {
    try { await local?.dispose(); } finally {
      db?.close(); DatabaseSync.prototype.prepare = originalPrepare; process.stderr.write = originalWrite;
      await new Promise<void>(resolve => trap.close(() => resolve()));
    }
  }
});
