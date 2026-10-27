import { vi } from 'vitest';
import './W6-bridge-sending-original.setup.mjs';

vi.mock('../../ui/server/sessionManager.js', () => ({ default: {}, ready: Promise.resolve() }));
