import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { startGatewayServer } from '../../src/gateway/server/GatewayServer.ts';
import { experimentalEntities } from '../../packages/sdk/src/entities.ts';
import { GatewayTransport } from '../../packages/sdk/src/transport.ts';

const input = JSON.parse(process.argv[2]);
const local = createLocalGateway({ projectRoot: input.projectRoot, pilotHome: input.projectRoot,
  env: { PILOT_HOME: input.projectRoot, PILOTDECK_STORAGE_ROOT: input.storageRoot, PILOTDECK_TELEMETRY_ENABLED: '0' },
  entityQueryAuthorizer: async query => {
    if (query.projectId !== input.scope.projectId || query.sessionId !== input.scope.sessionId) {
      throw Object.assign(new Error('query denied'), { code: 'ENTITY_SCOPE_DENIED' });
    }
    return input.scope;
  },
});
let server;
let transport;
try {
  server = await startGatewayServer({ gateway: local.gateway, port: 0, token: 'w6-local' });
  transport = new GatewayTransport({ url: server.wsUrl, token: server.token });
  const entities = experimentalEntities(transport);
  const query = { ...input.scope, sourceId: 'runtime-trace', entityType: 'lsp.query', limit: 1 };
  let oldCursorError;
  if (input.previousCursor) {
    try { await entities.query({ ...query, cursor: input.previousCursor }); }
    catch (error) { oldCursorError = error.code; }
  }
  const first = await entities.query(query);
  const second = first.nextCursor ? await entities.query({ ...query, cursor: first.nextCursor }) : undefined;
  console.log('W6_QUERY_RESULT:' + JSON.stringify({ pid: process.pid, first, second, oldCursorError }));
} finally {
  transport?.close();
  await server?.close();
  await local.dispose();
}
