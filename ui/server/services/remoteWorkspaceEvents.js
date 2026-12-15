import { setTimeout as delay } from 'node:timers/promises';
import { remoteWorkspaceFor } from '../../../src/runtime/workspace/SshWorkspace.js';

const monitors = new Map();
/** One remote watch per observed project, shared by all authenticated UI subscribers. */
export function observeRemoteProject(projectKey, home, send, resolveWorkspace = remoteWorkspaceFor) {
  const key = JSON.stringify([home, projectKey]);
  let monitor = monitors.get(key);
  if (!monitor) {
    if (monitors.size >= 32) throw new Error('Too many active remote project subscriptions.');
    monitor = { listeners: new Set(), abort: new AbortController(), last: { type: 'status', state: 'connecting' } };
    monitors.set(key, monitor);
    const emit = event => {
      if (event.type === 'status') monitor.last = event;
      for (const listener of monitor.listeners) listener(event);
    };
    void (async () => {
      let connection, release, cursor = '', attempts = 0;
      try {
        while (!monitor.abort.signal.aborted) {
          let slow;
          try {
            const workspace = resolveWorkspace(projectKey, home);
            if (!workspace) throw new Error('Remote project is unavailable.');
            if (connection !== workspace.connection) {
              release?.(); connection = workspace.connection; release = connection.retain(); cursor = '';
              emit({ type: 'status', state: 'connecting' });
            }
            await connection.connect();
            if (monitor.abort.signal.aborted) break;
            // A live SSH child can have a stalled Worker. Require a round trip
            // before announcing readiness, including after reconnect.
            const waitMs = cursor && !attempts ? 15000 : 0;
            slow = setTimeout(() => emit({ type: 'status', state: 'slow' }), waitMs + 3000);
            const change = await workspace.call('fs.watch', { cursor, waitMs }, { signal: monitor.abort.signal, timeoutMs: waitMs + 10000 });
            clearTimeout(slow);
            if (monitor.abort.signal.aborted) break;
            emit({ type: 'status', state: 'connected' });
            if (change.cursor !== cursor || attempts) emit({ type: 'files', revision: change.cursor });
            cursor = change.cursor; attempts = 0;
            // Coalesce bursts such as dependency installation without losing revisions.
            if (change.changed) await delay(250, undefined, { signal: monitor.abort.signal });
          } catch (error) {
            clearTimeout(slow);
            if (monitor.abort.signal.aborted) break;
            emit({ type: 'status', state: 'reconnecting', error: String(error.message ?? error) });
            await delay(Math.min(15000, 1000 * 2 ** Math.min(attempts++, 4)), undefined, { signal: monitor.abort.signal }).catch(() => {});
          }
        }
      } finally { release?.(); }
    })();
  }
  // One failed SSE writer must not interrupt the shared watch or disconnect
  // other clients. Each subscription owns its own cleanup, even on a retry.
  const deliver = event => {
    try { send(event); }
    catch { unsubscribe(); }
  };
  const unsubscribe = () => {
    if (!monitor.listeners.delete(deliver)) return;
    if (!monitor.listeners.size) { monitor.abort.abort(); monitors.delete(key); }
  };
  monitor.listeners.add(deliver);
  try { send(monitor.last); }
  catch (error) { unsubscribe(); throw error; }
  return unsubscribe;
}
