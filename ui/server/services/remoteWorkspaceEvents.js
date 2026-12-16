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
      let connection, release, cursor = '', attempts = 0, manual = false, epoch;
      try {
        while (!monitor.abort.signal.aborted) {
          let slow;
          try {
            const workspace = resolveWorkspace(projectKey, home);
            if (!workspace) throw new Error('Remote project is unavailable.');
            if (connection !== workspace.connection) {
              release?.(); connection = workspace.connection; release = connection.retain(); cursor = ''; manual = false;
              emit({ type: 'status', state: 'connecting' });
            }
            const hello = await connection.connect();
            if (hello.epoch !== epoch) {
              epoch = hello.epoch; manual = false; cursor = '';
            }
            if (monitor.abort.signal.aborted) break;
            // A live SSH child can have a stalled Worker. Require a round trip
            // before announcing readiness, including after reconnect.
            const waitMs = cursor && !attempts && !manual ? 15000 : 0;
            slow = setTimeout(() => emit({ type: 'status', state: 'slow' }), waitMs + 3000);
            let change;
            if (!manual) {
              // Bound watch registration independently of the shared SSH stream.
              const timeout = AbortSignal.timeout(waitMs + 10000);
              try {
                change = await workspace.call('fs.watch', { cursor, waitMs }, {
                  signal: AbortSignal.any([monitor.abort.signal, timeout]),
                });
                manual = change.manual === true;
              } catch (error) {
                if (!timeout.aborted || monitor.abort.signal.aborted) throw error;
                manual = true;
              }
            }
            if (manual) {
              // Confirm the project is actually reachable. Never repeat a large
              // recursive scan on a timer or treat a dead Worker as connected.
              const root = await workspace.call('fs.stat', { path: '.' }, { signal: monitor.abort.signal });
              clearTimeout(slow);
              if (monitor.abort.signal.aborted) break;
              if (root.type !== 'directory') throw new Error('Remote project is unavailable.');
              emit({ type: 'status', state: 'connected', manual: true });
              // A newly added subtree can exceed the watch budget. Invalidate
              // the last automatic listing once, without repeating scans on probes.
              if (attempts || cursor) emit({ type: 'files', revision: cursor });
              cursor = '';
              attempts = 0;
              await delay(15000, undefined, { signal: monitor.abort.signal });
              continue;
            }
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
