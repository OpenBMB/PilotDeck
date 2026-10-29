import { AgentLoopSidecarServer, AgentLoopSidecarTcpServer } from '../../../src/agent/modules/index.js';
import factory from '../../../src/cli/pilotdeck-agent-loop-default-factory.js';

const server = new AgentLoopSidecarTcpServer(new AgentLoopSidecarServer(factory));
const address = await server.listen({ host: '127.0.0.1', port: 0 });
process.send({ type: 'ready', ...address, pid: process.pid });
process.once('message', async message => {
  if (message?.type !== 'close') throw new Error('Expected close');
  await server.close();
  process.disconnect();
});
