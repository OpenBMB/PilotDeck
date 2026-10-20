import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const env = {...process.env};
for (const key of ['NODE_OPTIONS', 'PILOTDECK_AGENT_LOOP_FACTORY', 'PILOTDECK_AGENT_LOOP_TCP_PORT', 'PILOTDECK_AGENT_LOOP_TCP_HOST']) delete env[key];
const child = spawn(process.execPath, ['--import', 'tsx', 'src/cli/pilotdeck-agent-loop-sidecar.ts'],
  {cwd: root, env, stdio: ['pipe', 'pipe', 'pipe']});
let exit, stderr = '';
const exited = new Promise((resolveExit, reject) => {
  child.once('error', reject);
  child.once('exit', (code, signal) => {exit = {code, signal}; resolveExit(exit);});
});
child.stderr.on('data', chunk => {stderr += chunk;});
const received = [];
createInterface({input: child.stdout}).on('line', line => {received.push(JSON.parse(line));});
const cases = [
  {name: 'module_hello', message: {kind: 'request', messageId: 'b-protocol-hello', method: 'hello', payload: {}}},
  {name: 'acp_initialize', message: {jsonrpc: '2.0', id: 1, method: 'initialize', params: {protocolVersion: 1, clientCapabilities: {}, clientInfo: {name: 'B-audit', version: '1'}}}},
  {name: 'acp_new', message: {jsonrpc: '2.0', id: 2, method: 'session/new', params: {cwd: root, mcpServers: []}}},
  {name: 'acp_prompt', message: {jsonrpc: '2.0', id: 3, method: 'session/prompt', params: {sessionId: 'b-unbound-session', prompt: [{type: 'text', text: 'B_PROTOCOL_BOUNDARY'}]}}},
  {name: 'acp_cancel_notification', message: {jsonrpc: '2.0', method: 'session/cancel', params: {sessionId: 'b-unbound-session'}}},
];
const results = [];
async function waitFor(check, label) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (check()) return;
    if (exit) throw Error('CLI exited before ' + label + ': ' + JSON.stringify(exit));
    await new Promise(resolveWait => setTimeout(resolveWait, 10));
  }
  throw Error('Timed out: ' + label);
}
try {
  for (const item of cases) {
    const before = received.length;
    child.stdin.write(JSON.stringify(item.message) + '\n');
    await waitFor(() => received.length > before, item.name);
    const response = received[before];
    if (item.name === 'module_hello') {
      assert.equal(response.kind, 'response');
      assert.equal(response.inReplyTo, item.message.messageId);
      assert.equal(response.ok, true);
    } else {
      assert.equal(response.kind, 'error');
      assert.equal(response.code, 'INVALID_KIND');
      assert.equal(response.jsonrpc, undefined);
      assert.equal(response.id, undefined);
    }
    results.push({name: item.name, sent: item.message, received: response});
  }
  child.stdin.end();
  const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
  try {await exited;} finally {clearTimeout(timeout);}
  assert.equal(exit.code, 0, stderr);
  assert.equal(received.length, cases.length);
  const report = {pid: process.pid, node: process.version, childPid: child.pid, exit, stderr, results,
    moduleHandshakeAccepted: true, acpJsonRpcAccepted: false, notificationReceivedModuleError: true,
    executeRequestsSent: 0,
    limitation: 'Actual default CLI Module Protocol boundary, no ACP adapter/client, Gateway turn, permission round trip, provider, cancellation or drain acceptance.'};
  const target = resolve(here, 'artifacts/stdio-protocol-boundary.json');
  await mkdir(dirname(target), {recursive: true});
  await writeFile(target, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  if (!exit) {child.kill('SIGKILL'); await exited;}
}
