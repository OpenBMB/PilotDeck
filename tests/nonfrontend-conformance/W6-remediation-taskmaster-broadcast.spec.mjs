import assert from 'node:assert/strict';
import test from 'node:test';
import { broadcastTaskMasterProjectUpdate, broadcastTaskMasterTasksUpdate,
  broadcastMCPStatusChange, broadcastTaskMasterUpdate } from '../../ui/server/utils/taskmaster-websocket.js';

const payload = { nested: { enabled: true }, tasks: [{ id: 1, status: 'pending' }] };
const cases = [
  { type: 'taskmaster-project-updated', send: wss => broadcastTaskMasterProjectUpdate(wss, 'project', payload), fields: { projectName: 'project', taskMasterData: payload } },
  { type: 'taskmaster-tasks-updated', send: wss => broadcastTaskMasterTasksUpdate(wss, 'project', payload), fields: { projectName: 'project', tasksData: payload } },
  { type: 'taskmaster-mcp-status-changed', send: wss => broadcastMCPStatusChange(wss, payload), fields: { mcpStatus: payload } },
  { type: 'taskmaster-update', send: wss => broadcastTaskMasterUpdate(wss, 'configuration', payload), fields: { updateType: 'configuration', data: payload } },
];
for (const entry of cases) test(entry.type + ' reaches every open client once despite another send failure', t => {
  const errors = []; t.mock.method(console, 'error', (...args) => errors.push(args));
  const failure = new Error('client send');
  const first = [], last = [], closed = [];
  let failedCalls = 0;
  const clients = new Set([
    { readyState: 1, send: text => first.push(text) },
    { readyState: 1, send() { failedCalls++; throw failure; } },
    ...[0, 2, 3].map(readyState => ({ readyState, send: text => closed.push(text) })),
    { readyState: 1, send: text => last.push(text) },
  ]);
  const before = Date.now(); entry.send({ clients }); const after = Date.now();
  assert.equal(first.length, 1); assert.equal(last.length, 1); assert.equal(failedCalls, 1);
  assert.deepEqual(closed, []); assert.equal(first[0], last[0]);
  const message = JSON.parse(first[0]); const { timestamp, ...business } = message;
  assert.deepEqual(business, { type: entry.type, ...entry.fields });
  assert.ok(Date.parse(timestamp) >= before && Date.parse(timestamp) <= after);
  assert.equal(errors.length, 1); assert.equal(errors[0][1], failure);
  assert.deepEqual(payload, { nested: { enabled: true }, tasks: [{ id: 1, status: 'pending' }] });
});

test('Missing server or required selector refuses before iterating clients', t => {
  const warnings = []; t.mock.method(console, 'warn', (...args) => warnings.push(args));
  const wss = { get clients() { assert.fail('invalid admission must not inspect clients'); } };
  for (const entry of cases) entry.send(undefined);
  broadcastTaskMasterProjectUpdate(wss, '', payload);
  broadcastTaskMasterTasksUpdate(wss, undefined, payload);
  broadcastTaskMasterUpdate(wss, null, payload);
  assert.equal(warnings.length, 7);
});

test('General update preserves the original omitted-data default and empty audience', () => {
  let sent;
  broadcastTaskMasterUpdate({ clients: new Set([{ readyState: 1, send: text => { sent = JSON.parse(text); } }]) }, 'initialization');
  assert.deepEqual(sent.data, {}); assert.equal(sent.updateType, 'initialization');
  for (const entry of cases) entry.send({ clients: new Set() });
});
