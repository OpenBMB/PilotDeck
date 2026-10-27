import { vi } from 'vitest';

vi.mock('../../ui/server/sessionManager.js', () => ({ default: {}, ready: Promise.resolve() }));
vi.mock('../../src/pilot/staffdeck/projectBinding.js', () => ({
  ensureProjectBinding: async () => ({ status: 'disabled' }),
  projectBindingSummary: () => ({ status: 'disabled' }),
}));
