import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { RemoteTerminalStream } from '../../../src/runtime/workspace/RemoteTerminalStream.js';
import { remoteWorkspaceFor } from '../../../src/runtime/workspace/SshWorkspace.js';
import { resolveRegisteredProject } from './projectRegistration.js';
import { resolvePilotHome } from '../utils/pilotPaths.js';

/** User terminals are separate from agent terminals; closing a socket detaches. */
export async function connectRemoteShell(ws, input) {
  const home = resolvePilotHome(process.env);
  const root = await resolveRegisteredProject(input.projectPath, home);
  const workspace = remoteWorkspaceFor(root, home);
  if (!workspace) return undefined;
  const owner = `ui:${createHash('sha256').update(root + '\0' + String(input.sessionId || 'default') + '\0' + String(input.initialCommand || '')).digest('hex')}`;
  const release = workspace.connection.retain();
  const abort = new AbortController();
  let closed = ws.readyState !== 1, available = false;
  ws.once('close', () => { closed = true; abort.abort(); });
  let existing, processId;
  try {
    const processes = (await workspace.call('process.list', { owner })).processes;
    existing = input.remoteTerminalId ? processes.find(p => p.id === input.remoteTerminalId) : processes.find(p => p.status === 'running');
    if (closed) { release(); return () => {}; }
    if (input.remoteTerminalId && !existing) {
      ws.send(JSON.stringify({ type: 'remote_status', state: 'gone' }));
      ws.send(JSON.stringify({ type: 'output', data: '\r\n[The remote terminal no longer exists. Open a new terminal to continue.]\r\n' }));
      release(); return () => {};
    }
    processId = existing?.id || (await workspace.spawn(owner, input.initialCommand || 'exec "${SHELL:-/bin/sh}" -l', true)).processId;
  } catch (error) { release(); throw error; }
  const send = (data, offsets) => { if (!closed && ws.readyState === 1) ws.send(JSON.stringify({ type: 'output', data, ...offsets })); };
  const status = (state, error) => { if (!closed && ws.readyState === 1) ws.send(JSON.stringify({ type: 'remote_status', state, error })); };
  available = true; status('connected');
  if (!closed) ws.send(JSON.stringify({ type: 'remote_terminal', processId }));
  send(`\r\n[SSH · ${workspace.connection.profile.name}:${workspace.location.rootPath}${existing ? ' · reconnected' : ''}]\r\n`);
  let size = input.rows && input.cols ? { rows: input.rows, cols: input.cols } : undefined;
  const handle = async data => {
    if (data.type === 'resize') size = { rows: data.rows, cols: data.cols };
    if (!available || closed) {
      if (data.type === 'input') send('\r\n[SSH is unavailable; input was not sent. Wait for reconnection.]\r\n');
      return;
    }
    try {
      if (data.type === 'input' && typeof data.data === 'string') await workspace.call('process.input', { owner, processId, data: Buffer.from(data.data).toString('base64') });
      if (data.type === 'resize') await workspace.call('process.resize', { owner, processId, ...size });
    } catch (error) {
      available = false; status('reconnecting', error.message);
      send(`\r\n[SSH input/resize was interrupted. Input will not be replayed: ${error.message}]\r\n`);
    }
  };
  void (async () => {
    const offset = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
    const stdout = new RemoteTerminalStream(offset(input.stdoutOffset));
    const stderr = new RemoteTerminalStream(offset(input.stderrOffset));
    let attempts = 0, resizePending = true;
    try {
      while (!closed) {
        try {
          const result = await workspace.observe(owner, processId, stdout.readOffset, stderr.readOffset, 1000);
          if (closed) break;
          if (!available || attempts) {
            send('\r\n[SSH reconnected to the same terminal]\r\n');
          }
          if (size && (resizePending || !available || attempts)) await workspace.call('process.resize', { owner, processId, ...size });
          resizePending = false;
          if (!available || attempts) status('connected');
          available = true; attempts = 0;
          const exited = result.status === 'exited';
          if (result.stdout.truncated || result.stderr.truncated) send('\r\n[Earlier terminal output has expired]\r\n');
          const text = stdout.read(result.stdout, exited) + stderr.read(result.stderr, exited);
          send(text, { stdoutOffset: stdout.displayedOffset, stderrOffset: stderr.displayedOffset });
          if (exited && !result.stdout.hasMore && !result.stderr.hasMore) {
            available = false; status('exited'); send(`\r\n[Process exited with code ${result.exitCode}]\r\n`); break;
          }
        } catch (failure) {
          available = false;
          if (closed) break;
          if (/PROCESS_GONE:|WORKER_RESTARTED:/.test(String(failure))) {
            status('gone', failure.message);
            send('\r\n[The remote terminal no longer exists. Open a new terminal to continue; previous commands were not replayed.]\r\n'); break;
          }
          status('reconnecting', failure.message);
          if (!attempts) send('\r\n[SSH interrupted; reconnecting to the existing terminal…]\r\n');
          await delay(Math.min(15000, 1000 * 2 ** Math.min(attempts++, 4)), undefined, { signal: abort.signal }).catch(() => {});
        }
      }
    } finally { release(); }
  })();
  return handle;
}
