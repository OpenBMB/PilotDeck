import assert from 'node:assert/strict';
import {access, readFile, writeFile} from 'node:fs/promises';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';

const capabilitySuite = process.argv.includes('--capability-suite');
const source = new URL('./artifacts/' + (capabilitySuite ? 'model-startup-capabilities.json' : 'model-startup.json'), import.meta.url);
const report = JSON.parse(await readFile(source, 'utf8'));
assert.equal(report.passed, true); assert.deepEqual(report.http, []); assert.equal(report.cases.length, 3);
const expected = {
  'missing-model': "Cannot read properties of undefined (reading 'bindTurn')",
  'missing-execution': "Cannot read properties of undefined (reading 'prepare')",
  'identity-mismatch': "Sidecar module identity 'pilotdeck-agent-loop' does not match configured implementation 'b-required-other-implementation'.",
  'execute-disabled': 'Sidecar does not advertise a streaming execute capability.',
  'batch-only': 'Sidecar does not advertise a streaming execute capability.',
  'plugins-v1': 'Sidecar does not support AgentLoop plugins v1/minimal defaults; upgrade the sidecar.',
};
for (const item of report.cases) {
  assert.equal(item.originalModelPresent, true); assert.deepEqual(item.modelCalls, []);
  assert.equal(item.events.filter(event => event.type === 'turn_failed').length, 1);
  const terminal = item.events.filter(event => event.type === 'turn_completed'); assert.equal(terminal.length, 1);
  const result = terminal[0].result; assert.equal(result.type, 'error'); assert.equal(result.stopReason, 'model_error');
  assert.equal(result.turns, 0); assert.deepEqual(result.errors, [{code: 'agent_invalid_state', message: expected[item.mode]}]);
  const entries = item.disk.entries; assert.equal(entries.length, 6); assert.deepEqual(item.disk.diagnostics, []);
  assert.equal(entries.filter(entry => entry.type === 'agent_loop_operation_started').length, 0);
  assert.equal(entries.filter(entry => entry.type === 'assistant_message').length, 0);
  assert.deepEqual(entries.find(entry => entry.type === 'turn_result').result, result);
  new SessionRuntime().restore(entries);
  const replay = replayTranscriptEntries(entries); new ContextStore(replay.messages); validateCompletedToolProjection(replay.messages);
  assert.equal(replay.messages.filter(message => message.role === 'user').length, 1);
  assert.equal(item.connections, capabilitySuite || item.mode === 'identity-mismatch' ? 1 : 0);
  if (capabilitySuite) {
    assert.deepEqual(item.factoryMarkers, []); assert.equal(item.sidecarPids.length, 1);
    assert.equal(item.wire.length, 4);
    assert.deepEqual(item.wire.filter(row => row.direction === 'send').map(row => row.message.method), ['hello', 'capabilities']);
    const hello = item.wire[1].message, capabilities = item.wire[3].message;
    for (const field of ['moduleId', 'moduleInstanceId', 'connectionGeneration', 'capabilitiesVersion']) {
      assert.equal(typeof hello[field], 'string'); assert.ok(hello[field].length > 0);
      assert.equal(hello[field], capabilities[field]);
    }
    for (let i = 0; i < 4; i += 2) {
      const request = item.wire[i].message, response = item.wire[i + 1].message;
      assert.equal(response.ok, true); assert.equal(response.inReplyTo, request.messageId);
      assert.equal(response.moduleId, 'pilotdeck-agent-loop');
      if (i === 2) assert.deepEqual(response.payload, item.advertisedCapabilities);
    }
  } else if (item.mode === 'identity-mismatch') {
    assert.equal(item.wire.length, 2); const [request, response] = item.wire.map(row => row.message);
    assert.equal(request.method, 'hello'); assert.equal(response.ok, true); assert.equal(response.inReplyTo, request.messageId);
    assert.equal(response.moduleId, 'pilotdeck-agent-loop'); assert.equal(item.sidecarPids.length, 1);
  } else {assert.deepEqual(item.wire, []); assert.deepEqual(item.sidecarPids, []);}
  for (const pid of item.sidecarPids) assert.throws(() => process.kill(pid, 0), {code: 'ESRCH'});
}
assert.throws(() => process.kill(report.pid, 0), {code: 'ESRCH'});
await assert.rejects(access(report.root), {code: 'ENOENT'});
const result = {readerPid: process.pid, source: source.pathname, passed: true,
  modes: report.cases.map(item => item.mode), formalRestore: 'independent SessionRuntime/Context/pairing accepted for all three',
  entries: [6, 6, 6], execute: 0, modelCalls: 0, http: 0, cleanup: 'parent/stdio absent and temporary root absent'};
await writeFile(new URL('./artifacts/' + (capabilitySuite ? 'model-startup-capabilities-verification.json' : 'model-startup-verification.json'), import.meta.url), JSON.stringify(result, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify(result));
