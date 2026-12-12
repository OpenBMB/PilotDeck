import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { isLocalAuthDisabled } from '../../ui/shared/localAuth.js';

const authSource = (await fs.readFile(new URL('../../ui/server/middleware/auth.js', import.meta.url), 'utf8'))
  .replace(/^import .*;$/gm, '');

// Isolate environment parsing and middleware without opening the production DB.
function loadAuth(value) {
  const user = { id: 1, username: 'owner' };
  const jwt = {
    verify(token) {
      if (token !== 'valid-token') throw new Error('Invalid token');
      return { userId: 1 };
    },
  };
  return new Function('process', 'IS_PLATFORM', 'DISABLE_LOCAL_AUTH', 'jwt', 'userDb', 'appConfigDb', 'withAuthenticatedRequest',
    authSource.replace(/export \{[\s\S]*?\};/, '') + '\nreturn { authenticateToken, authenticateWebSocket };')(
    { env: {} }, false, isLocalAuthDisabled(value), jwt,
    { getFirstUser: () => user, getUserById: id => id === 1 ? user : null },
    { getOrCreateJwtSecret: () => 'test-secret' },
    (req, res, next) => next(),
  );
}

// Mirror the account contract exercised through Express in auth.defaults.test.js.
for (const value of ['0', 'false', 'typo', 'TRUE', ' ']) {
  test(`REST and WebSocket require credentials when flag is ${String(value)}`, async () => {
    const auth = loadAuth(value);
    assert.equal(auth.authenticateWebSocket(null), null);
    assert.equal(auth.authenticateWebSocket('invalid-token'), null);
    assert.equal(auth.authenticateWebSocket('valid-token').userId, 1);
    let status;
    const res = { status(code) { status = code; return this; }, json() {} };
    await auth.authenticateToken({ headers: {}, query: {} }, res, () => assert.fail('Anonymous REST request accepted'));
    assert.equal(status, 401);
    let accepted = false;
    await auth.authenticateToken({ headers: { authorization: 'Bearer valid-token' }, query: {} }, res, () => { accepted = true; });
    assert.equal(accepted, true);
  });
}

for (const value of [undefined, '', '1', 'true']) {
  test(`REST and WebSocket use the built-in user for flag ${String(value)}`, async () => {
    const auth = loadAuth(value);
    assert.equal(auth.authenticateWebSocket(null).userId, 1);
    const request = { headers: {}, query: {} };
    let accepted = false;
    await auth.authenticateToken(request, {}, () => { accepted = true; });
    assert.equal(accepted, true);
    assert.equal(request.user.id, 1);
  });
}

const serverSource = await fs.readFile(new URL('../../ui/server/index.js', import.meta.url), 'utf8');
const initializeUserSource = serverSource.match(/async function ensureLocalUserWhenAuthDisabled\(\) \{[\s\S]*?\n\}/)[0];
for (const [platform, disabled, hasUsers, expected] of [
  [true, false, false, 1], [false, true, false, 1],
  [false, false, false, 0], [true, false, true, 0], [false, true, true, 0],
]) {
  test(`built-in user initialization: platform=${platform}, bypass=${disabled}, existing=${hasUsers}`, async () => {
    let created = 0;
    const initialize = new Function('IS_PLATFORM', 'DISABLE_LOCAL_AUTH', 'userDb', 'bcrypt', 'crypto', 'console', 'c',
      initializeUserSource + '\nreturn ensureLocalUserWhenAuthDisabled;')(
      platform, disabled, { hasUsers: () => hasUsers, createUser: () => { created++; } },
      { hash: async () => 'random-password-hash' }, { randomBytes: () => ({ toString: () => 'random-password' }) },
      { log() {} }, { info: value => value },
    );
    await initialize();
    assert.equal(created, expected);
  });
}
