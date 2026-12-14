import crypto from 'node:crypto';
import bcrypt from 'bcrypt';

export async function createLocalUserIfNeeded({ isPlatform, disableLocalAuth, userDb }) {
  if ((!isPlatform && !disableLocalAuth) || userDb.hasUsers()) return false;
  const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
  userDb.createUser('local', passwordHash);
  return true;
}

export async function runServerStartupBeforeListen({
  initializeDatabaseFn,
  ensureLocalUserWhenAuthDisabledFn,
  configureWebPushFn
}) {
  if (typeof initializeDatabaseFn !== 'function') {
    throw new TypeError('initializeDatabaseFn is required');
  }
  if (typeof ensureLocalUserWhenAuthDisabledFn !== 'function') {
    throw new TypeError('ensureLocalUserWhenAuthDisabledFn is required');
  }
  if (typeof configureWebPushFn !== 'function') {
    throw new TypeError('configureWebPushFn is required');
  }

  await initializeDatabaseFn();
  await ensureLocalUserWhenAuthDisabledFn();
  configureWebPushFn();
}

export async function startServerAfterStartup({
  startupFn,
  listenFn
}) {
  if (typeof startupFn !== 'function') {
    throw new TypeError('startupFn is required');
  }
  if (typeof listenFn !== 'function') {
    throw new TypeError('listenFn is required');
  }

  await startupFn();
  return await listenFn();
}
