import { vi } from 'vitest';

vi.mock('../../src/cli/proxy.js', () => ({ installGlobalProxy: async () => {} }));
vi.mock('../../src/gateway/index.js', () => ({
  createRemoteGateway() { throw new Error('Real Gateway forbidden in W6 sending profile'); },
}));
vi.mock('../../ui/server/services/modelConfigurationState.js', () => ({
  getModelConfigurationState: () => ({ state: 'ready' }),
}));
vi.mock('../../ui/server/services/modelFreeHistory.js', () => ({
  createModelFreeHistory() { throw new Error('Model-free history outside W6 sending profile'); },
}));
vi.mock('../../ui/server/services/permissionSettings.js', () => ({
  readPermissionSettings: () => ({ permissionMode: 'default' }),
}));
