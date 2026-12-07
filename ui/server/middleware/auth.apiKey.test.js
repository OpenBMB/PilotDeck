// @vitest-environment node
import crypto from 'crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../load-env.js', () => ({}));
vi.mock('../database/db.js', () => ({
  db: {},
  userDb: { getFirstUser: () => undefined, getUserById: () => undefined },
  appConfigDb: { getOrCreateJwtSecret: () => 'synthetic-test-secret' },
}));

const run = async (headerValue) => {
  const { validateApiKey } = await import('./auth.js');
  const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json() { return this; } };
  const next = vi.fn();
  validateApiKey({ headers: { 'x-api-key': headerValue } }, res, next);
  return { status: res.statusCode, next };
};

beforeEach(() => { vi.resetModules(); vi.stubEnv('API_KEY', 'synthetic-api-key'); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it('accepts the configured API key', async () => {
  const { status, next } = await run('synthetic-api-key');
  expect(status).toBe(200);
  expect(next).toHaveBeenCalledOnce();
});

it.each([undefined, '', 'synthetic-api-ke', 'synthetic-api-key-extra', ['synthetic-api-key']])(
  'rejects %j with 401',
  async (value) => {
    const { status, next } = await run(value);
    expect(status).toBe(401);
    expect(next).not.toHaveBeenCalled();
  },
);

it('compares keys with crypto.timingSafeEqual, not ===', async () => {
  const spy = vi.spyOn(crypto, 'timingSafeEqual');
  await run('synthetic-api-key');
  expect(spy).toHaveBeenCalledOnce();
  expect(spy.mock.calls[0][0].length).toBe(spy.mock.calls[0][1].length);
});
