import { vi } from 'vitest';
vi.mock('../../ui/server/pilotdeck-bridge.js', () => ({
  getPilotDeckGateway() { throw new Error('Real Gateway forbidden'); },
}));
vi.mock('../../ui/server/projects.js', () => ({
  registeredProjectDirectory() { throw new Error('Real project lookup forbidden'); },
}));
