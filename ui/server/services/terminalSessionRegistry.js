import { logUiServerCatch } from "../utils/catchLog.js";
export const DEFAULT_TERMINAL_SESSION_TIMEOUT_MS = 30 * 60 * 1000;
export const DEFAULT_TERMINAL_BUFFER_ENTRIES = 5000;

/**
 * Owns the live PTY-to-WebSocket binding for the desktop terminal.
 *
 * A terminal session is identified by the UI's existing session key. PTY and
 * socket identity are both fenced: a late exit or close from a replaced owner
 * cannot remove the currently published session.
 */
export class TerminalSessionRegistry {
  #sessions = new Map();
  #owned = new Set();
  #registrations = new Map();
  #disposed = false;
  #disposalFailed = false;
  #disposalError;
  #disposalPromise;
  #ownershipVersion = 0;
  #timeoutMs;
  #maxBufferEntries;
  #setTimeout;
  #clearTimeout;

  constructor({
    timeoutMs = DEFAULT_TERMINAL_SESSION_TIMEOUT_MS,
    maxBufferEntries = DEFAULT_TERMINAL_BUFFER_ENTRIES,
    setTimeoutFn = globalThis.setTimeout,
    clearTimeoutFn = globalThis.clearTimeout,
  } = {}) {
    if (!Number.isFinite(timeoutMs) || timeoutMs < 0) {
      throw new TypeError('Terminal session timeout must be a non-negative finite number.');
    }
    if (!Number.isInteger(maxBufferEntries) || maxBufferEntries < 1) {
      throw new TypeError('Terminal session buffer limit must be a positive integer.');
    }
    this.#timeoutMs = timeoutMs;
    this.#maxBufferEntries = maxBufferEntries;
    this.#setTimeout = setTimeoutFn;
    this.#clearTimeout = clearTimeoutFn;
  }

  get size() {
    return this.#sessions.size;
  }

  get isDisposed() {
    return this.#disposed;
  }

  get(key) {
    const session = this.#sessions.get(key);
    return session ? this.#snapshot(key, session) : null;
  }

  register(key, { pty, ws, projectPath, sessionId }) {
    this.#assertKey(key);
    if (!pty) throw new TypeError('Terminal session requires a PTY.');
    const registration = Symbol();
    this.#registrations.set(key, registration);
    let session;
    try {
      session = this.#track(key, {pty, ws, projectPath, sessionId});
      if (this.#disposed || this.#registrations.get(key) !== registration) {
        this.#requestStop(session);
        return null;
      }
      const prior = this.#sessions.get(key);
      if (prior) this.#stop(key, prior);
      if (this.#disposed || this.#registrations.get(key) !== registration) {
        this.#requestStop(session);
        return null;
      }
      this.#sessions.set(key, session);
      return this.#snapshot(key, session);
    } catch (error) {
      if (session) {
        try { this.#requestStop(session); }
        catch (stopError) {
          if (stopError !== error) throw new AggregateError([error, stopError], 'Terminal registration cleanup failed');
        }
      }
      throw error;
    } finally {
      if (this.#registrations.get(key) === registration) this.#registrations.delete(key);
    }
  }

  #track(key, {pty, ws, projectPath, sessionId}) {
    const session = {
      pty,
      ws: ws ?? null,
      buffer: [],
      timeoutId: null,
      timeoutToken: null,
      projectPath,
      sessionId,
      stopping: false,
      stopFailed: false,
      stopError: undefined,
      exitPromise: null,
      confirmExit: null,
      exitSubscription: null,
      exitFailed: false,
      exitError: undefined,
    };
    this.#owned.add(session);
    this.#ownershipVersion++;
    if (typeof pty.onExit === 'function') {
      session.exitPromise = new Promise(resolve => { session.confirmExit = resolve; });
      try {
        session.exitSubscription = pty.onExit(() => {
          if (session.stopping) this.#remove(key, session);
          this.#owned.delete(session);
          session.confirmExit();
          session.exitSubscription?.dispose();
        });
      } catch (error) {
        session.exitFailed = true;
        session.exitError = error;
        session.confirmExit();
        try { this.#requestStop(session); }
        catch (stopError) {
          throw new AggregateError([error, stopError], 'Terminal exit subscription and cleanup failed');
        }
        throw error;
      }
      if (!this.#owned.has(session)) session.exitSubscription?.dispose();
    }
    return session;
  }

  /** Stop the current PTY before a login command replaces it. */
  replace(key) {
    if (this.#disposed) return false;
    const session = this.#sessions.get(key);
    if (!session) return false;
    this.#stop(key, session);
    return true;
  }

  reconnect(key, pty, ws) {
    const session = this.#current(key, pty);
    if (!session || session.stopping || this.#disposed) return null;
    this.#cancelTimeout(session);
    session.ws = ws;
    return this.#snapshot(key, session);
  }

  appendOutput(key, pty, chunk) {
    const session = this.#current(key, pty);
    if (!session) return null;
    if (session.buffer.length >= this.#maxBufferEntries) session.buffer.shift();
    session.buffer.push(chunk);
    return this.#snapshot(key, session);
  }

  complete(key, pty) {
    const session = this.#current(key, pty);
    if (!session) return null;
    const snapshot = this.#snapshot(key, session);
    this.#remove(key, session);
    this.#owned.delete(session);
    session.confirmExit?.();
    session.exitSubscription?.dispose();
    return snapshot;
  }

  write(key, pty, ws, data) {
    if (this.#disposed) return false;
    const session = this.#current(key, pty);
    if (!session || session.stopping || session.ws !== ws || typeof session.pty?.write !== 'function') return false;
    session.pty.write(data);
    return true;
  }

  resize(key, pty, ws, columns, rows) {
    if (this.#disposed) return false;
    const session = this.#current(key, pty);
    if (!session || session.stopping || session.ws !== ws || typeof session.pty?.resize !== 'function') return false;
    session.pty.resize(columns, rows);
    return true;
  }

  detach(key, pty, ws) {
    if (this.#disposed) return null;
    const session = this.#current(key, pty);
    if (!session || session.ws !== ws) return null;
    session.ws = null;
    this.#cancelTimeout(session);
    const timeoutToken = Symbol();
    session.timeoutToken = timeoutToken;
    session.timeoutId = this.#setTimeout(() => {
      const timedOut = this.#current(key, pty);
      if (!timedOut || timedOut.ws || timedOut.timeoutToken !== timeoutToken) return;
      try { this.#stop(key, timedOut); }
      catch (error) { logUiServerCatch('terminal-session.timeout', error); }
    }, this.#timeoutMs);
    return this.#snapshot(key, session);
  }

  dispose() {
    if (this.#disposed) {
      if (this.#disposalFailed) throw this.#disposalError;
      return;
    }
    this.#disposed = true;
    const failures = [];
    for (const session of [...this.#owned]) {
      this.#cancelTimeout(session);
      try {
        this.#requestStop(session);
        if (!session.exitPromise) {
          for (const [key, active] of this.#sessions) if (active === session) this.#remove(key, session);
        }
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length) {
      this.#disposalFailed = true;
      this.#disposalError = failures.length === 1 ? failures[0]
        : new AggregateError(failures, 'Terminal session cleanup is unconfirmed');
      throw this.#disposalError;
    }
  }

  disposeAsync() {
    if (this.#disposalPromise) return this.#disposalPromise;
    let resolveDisposal;
    let rejectDisposal;
    this.#disposalPromise = new Promise((resolve, reject) => {
      resolveDisposal = resolve;
      rejectDisposal = reject;
    });
    try { this.dispose(); } catch { /* The drain reports retained cleanup errors. */ }
    this.#waitForExit().then(resolveDisposal, rejectDisposal);
    return this.#disposalPromise;
  }

  async #waitForExit() {
    const failures = new Set();
    if (this.#disposalFailed) failures.add(this.#disposalError);
    let version;
    do {
      version = this.#ownershipVersion;
      await Promise.all([...this.#owned].map(async session => {
        if (session.exitFailed) failures.add(session.exitError);
        if (session.stopFailed) { failures.add(session.stopError); return; }
        if (session.exitFailed) return;
        if (!session.exitPromise) {
          failures.add(new Error('Terminal PTY exit confirmation is unavailable'));
          return;
        }
        await session.exitPromise;
        if (session.exitFailed) failures.add(session.exitError);
      }));
    } while (version !== this.#ownershipVersion);
    if (failures.size === 1) throw [...failures][0];
    if (failures.size) throw new AggregateError([...failures], 'Terminal session cleanup is unconfirmed');
  }

  #current(key, pty) {
    const session = this.#sessions.get(key);
    return session?.pty === pty ? session : null;
  }

  #stop(key, session) {
    this.#cancelTimeout(session);
    this.#requestStop(session);
    this.#remove(key, session);
  }

  #requestStop(session) {
    if (session.stopFailed) throw session.stopError;
    if (session.stopping) return;
    session.stopping = true;
    try {
      session.pty.kill();
    } catch (error) {
      session.stopFailed = true;
      session.stopError = error;
      throw error;
    }
  }

  #remove(key, session) {
    this.#cancelTimeout(session);
    if (this.#sessions.get(key) === session) this.#sessions.delete(key);
  }

  #cancelTimeout(session) {
    session.timeoutToken = null;
    if (session.timeoutId === null) return;
    this.#clearTimeout(session.timeoutId);
    session.timeoutId = null;
  }

  #snapshot(key, session) {
    return {
      key,
      pty: session.pty,
      ws: session.ws,
      buffer: [...session.buffer],
      projectPath: session.projectPath,
      sessionId: session.sessionId,
    };
  }

  #assertKey(key) {
    if (typeof key !== 'string' || !key) throw new TypeError('Terminal session key must be a non-empty string.');
  }
}
