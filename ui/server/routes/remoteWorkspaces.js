import express from 'express';
import { posix } from 'node:path';
import { listConnections, saveConnection, readConnection, readRemoteProject, validateConnection, connectionTransportKey, connectionProjects, deleteConnection, ConnectionInUseError, withConnectionMutation, registerRemoteProject } from '../../../src/runtime/workspace/registry.js';
import { connectionFor, disposeConnections, reconnectProject, SshConnection, SshWorkspace } from '../../../src/runtime/workspace/SshWorkspace.js';
import { resolvePilotHome } from '../utils/pilotPaths.js';
import { addProjectManually } from '../projects.js';
import { PortForwards } from '../../../src/runtime/workspace/PortForwards.js';
import { resolveRegisteredProject } from '../services/projectRegistration.js';
import { observeRemoteProject, restartRemoteWatches } from '../services/remoteWorkspaceEvents.js';

const forwardManagers = new Map();
function forwards() {
  const home = resolvePilotHome(process.env);
  if (!forwardManagers.has(home)) forwardManagers.set(home, new PortForwards());
  return forwardManagers.get(home);
}

const router = express.Router();
const route = handler => async (req, res) => { try { await handler(req, res); } catch (error) {
  res.status(error instanceof ConnectionInUseError ? 409 : 400).json({ error: error instanceof Error ? error.message : String(error), ...(error instanceof ConnectionInUseError ? { code: error.code, projects: error.projects } : {}) });
} };
const resolvePath = (input, home) => {
  if (typeof input !== 'string' || /[\0\r\n]/.test(input)) throw new Error('Invalid remote path.');
  return !input || input === '~' ? home : input.startsWith('~/') ? posix.join(home, input.slice(2)) : posix.resolve(home, input);
};
async function withFilesystem(id, operation) {
  const connection = connectionFor(resolvePilotHome(process.env), id);
  const release = connection.retain();
  try {
    const hello = await connection.connect();
    return await operation(new SshWorkspace(connection, '/'), hello.home);
  } finally { release(); }
}
const filesystemRoute = handler => route((req, res) =>
  withFilesystem(req.params.id, (workspace, home) => handler(req, res, workspace, home)));
router.get('/connections', route(async (_req, res) => res.json({ connections: await listConnections(resolvePilotHome(process.env)) })));
router.post('/connections', route(async (req, res) => {
  if (req.body.id !== undefined) throw new Error('Use the connection edit endpoint to update an existing host.');
  res.json(await saveConnection(resolvePilotHome(process.env), req.body));
}));
router.put('/connections/:id', route(async (req, res) => {
  const home = resolvePilotHome(process.env), id = req.params.id;
  const profile = await withConnectionMutation(home, id, async () => {
    const previous = readConnection(home, id);
    const candidate = validateConnection({ ...req.body, id });
    if (connectionTransportKey(previous) !== connectionTransportKey(candidate)) {
      const refs = await connectionProjects(home, id);
      const user = host => host.includes('@') ? host.slice(0, host.lastIndexOf('@')) : '';
      if (refs.length && user(previous.host) !== user(candidate.host)) throw new Error('Create a new connection to use a different SSH account.');
      const probe = new SshConnection(candidate);
      try {
        await probe.connect();
        for (const { project } of refs) {
          const workspace = new SshWorkspace(probe, project.location.rootPath);
          if ((await workspace.stat('.')).type !== 'directory') throw new Error(`Project directory is unavailable: ${project.location.rootPath}`);
        }
      } finally { probe.dispose(); }
    }
    return saveConnection(home, candidate, previous.sessionRevision);
  });
  connectionFor(home, id); // Retire idle old transports even if no new project operation follows.
  forwards().list(profile);
  res.json(profile);
}));
router.delete('/connections/:id', route(async (req, res) => {
  await deleteConnection(resolvePilotHome(process.env), req.params.id);
  disposeConnections(resolvePilotHome(process.env), req.params.id);
  forwards().closeConnection(req.params.id);
  res.json({ deleted: true });
}));
router.post('/connections/:id/connect', route(async (req, res) => {
  const connection = connectionFor(resolvePilotHome(process.env), req.params.id);
  const hello = await connection.connect(); res.json({ connected: true, home: hello.home, platform: hello.platform, capabilities: hello.capabilities });
}));
router.post('/connections/:id/disconnect', route(async (req, res) => { connectionFor(resolvePilotHome(process.env), req.params.id).disconnect(); res.json({ disconnected: true }); }));
router.get('/connections/:id/ports', route(async (req, res) => {
  res.json({ ports: forwards().list(readConnection(resolvePilotHome(process.env), req.params.id)) });
}));
router.post('/connections/:id/ports', route(async (req, res) => {
  res.json(await forwards().add(readConnection(resolvePilotHome(process.env), req.params.id), req.body.remotePort, req.body.localPort ?? 0));
}));
router.delete('/connections/:id/ports/:portId', route(async (req, res) => {
  readConnection(resolvePilotHome(process.env), req.params.id);
  forwards().remove(req.params.id, req.params.portId); res.json({ deleted: true });
}));
router.post('/projects/:project/:action(check|reconnect)', route(async (req, res) => {
  const home = resolvePilotHome(process.env);
  const root = await resolveRegisteredProject(req.params.project, home);
  const project = readRemoteProject(root, home);
  if (!project) throw new Error('This project is not on an SSH server.');
  const { connectionId, rootPath } = project.location;
  const started = performance.now();
  if (req.params.action === 'reconnect') {
    await reconnectProject(home, connectionId, rootPath);
    restartRemoteWatches(home, connectionId);
  } else {
    const workspace = new SshWorkspace(connectionFor(home, connectionId), rootPath);
    const info = await workspace.stat('.', AbortSignal.timeout(10_000));
    if (info.type !== 'directory') throw new Error('Remote project is unavailable.');
  }
  res.json({ elapsedMs: Math.round(performance.now() - started) });
}));

router.get('/projects/:project/tasks', route(async (req, res) => {
  const home = resolvePilotHome(process.env);
  const root = await resolveRegisteredProject(req.params.project, home);
  const project = readRemoteProject(root, home);
  if (!project) throw new Error('This project is not on an SSH server.');
  const workspace = new SshWorkspace(connectionFor(home, project.location.connectionId), project.location.rootPath);
  const { tasks } = await workspace.call('process.tasks', { project: project.id });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ tasks: tasks.sort((a, b) => b.startedAt - a.startedAt) });
}));
router.get('/projects/:project/events', async (req, res) => {
  let cleanup;
  try {
    const home = resolvePilotHome(process.env);
    const root = await resolveRegisteredProject(req.params.project, home);
    if (!readRemoteProject(root, home)) throw new Error('This project is not on an SSH server.');
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.on('close', () => cleanup?.());
    cleanup = observeRemoteProject(root, home, event => { if (!res.destroyed) res.write(`data: ${JSON.stringify(event)}\n\n`); });
    if (res.destroyed) cleanup();
  } catch (error) {
    cleanup?.();
    if (res.headersSent) { res.write(`data: ${JSON.stringify({ type: 'status', state: 'disconnected', error: String(error.message ?? error) })}\n\n`); res.end(); }
    else res.status(400).json({ error: String(error.message ?? error) });
  }
});
router.get('/connections/:id/browse', filesystemRoute(async (req, res, workspace, home) => {
  const path = (await workspace.call('fs.realpath', { path: resolvePath(req.query.path ?? '', home) })).path;
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid directory offset.');
  const { entries, nextOffset } = await workspace.call('fs.list', { path, offset, limit: 500 });
  entries.sort((a, b) => Number(b.type === 'directory') - Number(a.type === 'directory') || a.name.localeCompare(b.name, undefined, { numeric: true }));
  res.json({ path, nextOffset, entries: entries.map(e => ({ ...e, path: posix.join(path, e.name) })) });
}));
router.post('/connections/:id/folders', filesystemRoute(async (req, res, workspace, home) => {
  const { name, parentPath } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 255 || /[/\\\0\r\n]/.test(name) || ['.', '..'].includes(name.trim())) throw new Error('Invalid folder name.');
  const parent = resolvePath(parentPath, home);
  if ((await workspace.stat(parent)).type !== 'directory') throw new Error('Choose a parent directory.');
  const path = posix.join(parent, name.trim());
  const { created } = await workspace.call('fs.mkdir', { path, exclusive: true });
  if (created === false) return res.status(409).json({ error: 'Folder already exists' });
  if (created !== true) throw new Error('Folder creation was not confirmed by the remote worker.');
  res.json({ path: (await workspace.call('fs.realpath', { path })).path });
}));
router.get('/connections/:id/preview', filesystemRoute(async (req, res, workspace, home) => {
  const path = resolvePath(req.query.path, home), info = await workspace.stat(path);
  const metadata = { name: posix.basename(path), path, size: info.size };
  if (info.type !== 'file' || info.size > 10 * 1024 * 1024) return res.json({ ...metadata, kind: 'unavailable' });
  const { bytes } = await workspace.read(path);
  const images = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
  const imageType = images[posix.extname(path).toLowerCase()];
  res.setHeader('Cache-Control', 'no-store');
  if (imageType && bytes.length <= 2 * 1024 * 1024) return res.json({ ...metadata, kind: 'image', content: `data:${imageType};base64,${bytes.toString('base64')}` });
  if (imageType || bytes.subarray(0, 128 * 1024).includes(0)) return res.json({ ...metadata, kind: 'unavailable' });
  try {
    const truncated = bytes.length > 128 * 1024;
    const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 128 * 1024), { stream: truncated });
    res.json({ ...metadata, kind: 'text', content, truncated });
  } catch { res.json({ ...metadata, kind: 'unavailable' }); }
}));
router.post('/projects', route(async (req, res) => {
  const home = resolvePilotHome(process.env), { connectionId, path: requested, name, createDirectory } = req.body;
  if (typeof requested !== 'string' || !requested.trim()) throw new Error('Choose a remote directory.');
  const { canonical, profile } = await withFilesystem(connectionId, async (workspace, serverHome) => {
    const path = resolvePath(requested, serverHome);
    if (createDirectory) await workspace.mkdir(path);
    if ((await workspace.stat(path)).type !== 'directory') throw new Error('Choose a directory.');
    const { path: canonical } = await workspace.call('fs.realpath', { path });
    return { canonical, profile: workspace.connection.profile };
  });
  const { projectKey, project } = await registerRemoteProject(home, connectionId, canonical, name);
  const registered = await addProjectManually(projectKey);
  res.json({ success: true, project: { ...registered, displayName: project.name, location: project.location, executionHost: profile.name, remoteLabel: `${profile.host}:${canonical}` } });
}));
export default router;
