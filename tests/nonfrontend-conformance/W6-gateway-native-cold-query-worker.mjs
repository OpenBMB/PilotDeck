import { existsSync, readFileSync } from 'node:fs';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';
import { createAgentProjectSessionStorage } from '../../src/session/index.ts';
import { getPilotProjectChatDir } from '../../src/pilot/index.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

const input = JSON.parse(process.argv[2]);
const calls = { model: 0, title: 0, restore: 0, append: 0, loads: 0, writerLocksSeen: 0 };
const forbid = name => () => { calls[name]++; throw new Error('Unexpected cold query execution: ' + name); };
const original = readFileSync(input.historyPath);
const local = createLocalGateway({ projectRoot: input.root, pilotHome: input.root,
  env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_TELEMETRY_DISABLED: '1' },
  __testModelFactory: () => ({ stream: forbid('model'), complete: forbid('model'),
    getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ['text'] }),
    getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined }),
  sessionTitleProviderFactory: () => ({ providerId: 'cold-query-forbidden', generate: forbid('title') }),
  nativeSessionStorage: {
    getProjectChatDir: value => getPilotProjectChatDir(value.projectRoot, value.pilotHome),
    createSessionStorage(value) {
      const storage = createAgentProjectSessionStorage(value);
      const load = storage.persistence.load.bind(storage.persistence);
      storage.restore = forbid('restore');
      storage.persistence.append = forbid('append');
      storage.persistence.load = async () => {
        calls.loads++;
        if (existsSync(input.historyPath + '.writer.lock')) calls.writerLocksSeen++;
        try { return await load(); }
        finally { if (existsSync(input.historyPath + '.writer.lock')) calls.writerLocksSeen++; }
      };
      return storage;
    },
  },
});
let server;
try {
  await local.ready;
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w6-cold-native-query' });
  const stopped = new Promise(resolve => process.once('message', resolve));
  process.send({ type: 'ready', pid: process.pid, wsUrl: server.wsUrl, token: server.token });
  await stopped;
} finally {
  await server?.close();
  await local.dispose();
  process.send({ type: 'closed', pid: process.pid, calls,
    bytesUnchanged: original.equals(readFileSync(input.historyPath)),
    writerLockAbsent: !existsSync(input.historyPath + '.writer.lock') });
  process.disconnect();
}
