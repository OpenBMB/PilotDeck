import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import identities from './processIdentity.cjs';
import { AsyncLocalStorage } from 'node:async_hooks';
import { recordPluginDeletionParticipantStage, resolvePluginDeletionParticipantDatabase } from '../../../src/cli/PluginDeletionParticipant.js';

const require = createRequire(import.meta.url);
const file = resolvePluginDeletionParticipantDatabase();
const token = randomUUID();
const queues = new Map();
const operationScope = new AsyncLocalStorage();
let uncertain;
let closing = false;
const refusal = (message, code = 'plugin_runtime_owned') => Object.assign(new Error(message), { code });

function transaction(operation) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const { DatabaseSync } = require('node:sqlite');
  const database = new DatabaseSync(file);
  let acquired = false;
  try {
    database.exec('PRAGMA busy_timeout = 0');
    database.exec('CREATE TABLE IF NOT EXISTS owner (id INTEGER PRIMARY KEY CHECK(id = 1), value TEXT NOT NULL)');
    database.exec('BEGIN IMMEDIATE');
    acquired = true;
    const result = operation(database);
    database.exec('COMMIT');
    acquired = false;
    return result;
  } catch (error) {
    if (error?.errcode === 5 || error?.errcode === 6) throw refusal('Plugin runtime ownership is busy; no operation was admitted.');
    throw error;
  } finally {
    try { if (acquired) database.exec('ROLLBACK'); }
    finally { database.close(); }
  }
}

const read = database => {
  const row = database.prepare('SELECT value FROM owner WHERE id = 1').get();
  return row ? JSON.parse(row.value) : null;
};
const write = (database, value) => database.prepare('INSERT OR REPLACE INTO owner (id, value) VALUES (1, ?)').run(JSON.stringify(value));

export function assertPluginRuntimeOwner() {
  if (closing) throw refusal('Plugin runtime is draining.');
  if (uncertain) throw refusal(uncertain, 'result_unknown');
  return transaction(database => {
    const current = read(database);
    if (current) {
      if (current.state === 'result_unknown') throw refusal(current.reason, 'result_unknown');
      if (current.token === token) {
        if (current.deletion && current.deletion.stage !== 'released'
          && operationScope.getStore()?.operationId !== current.deletion.operationId) {
          throw refusal('Original plugin completion remains unconfirmed.', 'result_unknown');
        }
        return;
      }
      const alive = identities.sameProcess(current.identity, identities.getProcessIdentity(current.identity.pid));
      // A dead Web process does not prove that its plugin subprocesses stopped.
      throw refusal(alive ? 'Plugin runtime belongs to another Web process.'
        : 'Previous plugin runtime exit is unconfirmed; reconcile its owned processes before continuing.', alive ? 'plugin_runtime_owned' : 'result_unknown');
    }
    const identity = identities.getProcessIdentity(process.pid);
    if (!identity?.birth) throw refusal('Cannot establish plugin runtime owner identity.', 'result_unknown');
    write(database, { token, identity, state: 'active' });
  });
}

export async function withPluginRuntimeOperation(name, operation) {
  // Installation learns the manifest name only after checkout. Serialize host
  // management so it cannot race a named uninstall/start in this process.
  const key = 'runtime';
  const previous = queues.get(key);
  let release;
  const current = new Promise(resolve => { release = resolve; });
  queues.set(key, current);
  try {
    if (previous) await previous;
    assertPluginRuntimeOwner();
    const scope = { active: true };
    try { return await operationScope.run(scope, operation); }
    finally { scope.active = false; }
  } finally {
    release();
    if (queues.get(key) === current) queues.delete(key);
  }
}

export function capturePluginRuntimeParticipant({ operationId, pluginName, pluginPath, managedRoot }) {
  const scope = operationScope.getStore();
  if (!scope?.active || !/^[a-zA-Z0-9_-]{1,128}$/.test(operationId)) {
    throw refusal('Plugin participant requires the original admitted operation.', 'result_unknown');
  }
  const binding = Object.freeze({ operationId, pluginName, pluginPath, managedRoot });
  if (scope.operationId && scope.operationId !== operationId) throw refusal('Plugin operation identity changed.', 'result_unknown');
  scope.operationId = operationId;
  const assertOriginal = () => {
    if (!scope.active || operationScope.getStore() !== scope) throw refusal('Original plugin operation is unavailable.', 'result_unknown');
    assertPluginRuntimeOwner();
  };
  const record = stage => {
    assertOriginal();
    recordPluginDeletionParticipantStage(file, token, binding, stage);
  };
  record('prepared');
  return Object.freeze({ assertOriginal, record });
}

export function markPluginRuntimeUnknown({ name, stage, error }) {
  uncertain = `Plugin ${name}: ${stage}: ${error.message}; runtime/configuration agreement is unconfirmed.`;
  try {
    transaction(database => {
      const current = read(database);
      if (current?.token !== token) throw refusal('Plugin runtime owner changed.', 'result_unknown');
      write(database, { ...current, state: 'result_unknown', name, stage, reason: uncertain });
    });
  } catch (failure) {
    // Keep the local refusal even if the diagnostic cannot be published. The
    // persistent original claim still prevents a different process taking over.
    return `${uncertain} Ownership diagnostic failed: ${failure.message}`;
  }
  return uncertain;
}

export function getPluginRuntimeOwnership() {
  if (uncertain) return { state: 'result_unknown', local: true, reason: uncertain };
  if (closing) return { state: 'draining', local: true };
  if (!fs.existsSync(file)) return { state: 'unclaimed' };
  return transaction(database => {
    const current = read(database);
    if (!current) return { state: 'unclaimed' };
    const alive = identities.sameProcess(current.identity, identities.getProcessIdentity(current.identity.pid));
    const pendingDeletion = current.deletion && current.deletion.stage !== 'released';
    return { state: current.state === 'result_unknown' || !alive || pendingDeletion ? 'result_unknown' : 'active',
      local: current.token === token, owner: current.identity,
      ...(!alive ? { reason: 'Previous plugin runtime exit is unconfirmed.' }
        : pendingDeletion ? { reason: 'Original plugin completion remains unconfirmed.' }
        : current.reason ? { reason: current.reason } : {}) };
  });
}

export async function drainPluginRuntimeOwner(stop) {
  closing = true;
  try {
    await Promise.all([...queues.values()]);
    try { await stop(); }
    catch (error) {
      markPluginRuntimeUnknown({ name: '*', stage: 'shutdown-drain', error });
      throw error;
    }
    if (!uncertain && fs.existsSync(file)) transaction(database => {
      const current = read(database);
      if (current?.token === token && (!current.deletion || current.deletion.stage === 'released')) {
        database.prepare('DELETE FROM owner WHERE id = 1').run();
      }
    });
  } finally { closing = false; }
}
