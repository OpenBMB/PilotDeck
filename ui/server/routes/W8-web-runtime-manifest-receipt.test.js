import express from 'express';
import http from 'node:http';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../pilotdeck-bridge.js', () => ({ getPilotDeckGateway: vi.fn() }));
vi.mock('../database/db.js', () => ({ applyCustomSessionNames: rows => rows }));
vi.mock('../projects.js', () => ({ registeredProjectDirectory: vi.fn() }));
import { createModuleRuntimeRouter } from './modules.js';

describe('W8 web runtime manifest receipt', () => it('projects the selected implementation and host capabilities', async () => {
  const app = express();
  app.use('/api/modules', createModuleRuntimeRouter({
    loadConfig: () => ({ modules: {
      knowledge: {
        enabled: true,
        provider: 'pilotdeck',
        implementationId: 'staffdeck.knowledge',
        contract: 'knowledge-http/v1',
        transport: 'module-http-v2',
        methods: ['query', 'list_documents'],
        endpoint: 'http://private.invalid',
        credentialEnv: 'W8_PRIVATE_TOKEN',
      },
    } }),
    getGateway: async () => ({ describeServer: async () => ({ capabilities: ['knowledge_query', 'host-bound'] }) }),
  }));
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/modules/runtime`);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.modules.knowledge).toEqual({
      enabled: true,
      provider: 'pilotdeck',
      implementationId: 'staffdeck.knowledge',
      contract: 'knowledge-http/v1',
      transport: 'module-http-v2',
      methods: ['query', 'list_documents'],
    });
    expect(body.gatewayCapabilities).toEqual(['knowledge_query', 'host-bound']);
    expect(body.modules.knowledge.endpoint).toBeUndefined();
    expect(body.modules.knowledge.credentialEnv).toBeUndefined();
    expect(body.runtime.gatewayState).toBe('ready');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
}));

it('marks host-adapter slots unavailable when the selected binding cannot declare operations', async () => {
  const app = express();
  app.use((req, _res, next) => { req.user = { id: 'local' }; next(); });
  const selected = [];
  app.use('/api/modules', createModuleRuntimeRouter({
    loadConfig: () => ({ webui: { staffdeckCopy: {
      enabled: true, contract: 'staffdeck.enterprise-copy/v1', pilotDeckUserId: 'local',
      tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target',
    } }, modules: { tools: { enabled: true }, modelProvider: { enabled: true } } }),
    getGateway: async () => ({ describeServer: async () => ({ capabilities: [] }) }),
    getHostCapabilities: async ({ principal }) => { selected.push(principal); return { operations: [] }; },
  }));
  const server = http.createServer(app);
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/modules/runtime`, {
      headers: { cookie: 'unused' },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.runtime.unavailableSlots).toEqual(['agentLoop', 'skills', 'tools', 'context', 'modelProvider']);
    expect(selected).toEqual([{
      pilotDeckUserId: 'local', tenantId: 'tenant', actorUserId: 'actor', agentId: 'target',
    }]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
