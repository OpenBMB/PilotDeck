import { logUiServerCatch } from "../utils/catchLog.js";
import express from 'express';
import path from 'path';
import http from 'http';
import mime from 'mime-types';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import {
  scanPlugins,
  getPluginsConfig,
  updatePluginsConfig,
  getPluginsDir,
  getPluginDir,
  resolvePluginAssetPath,
  installPluginFromGit,
  updatePluginFromGit,
} from '../utils/plugin-loader.js';
import {
  startPluginServer,
  stopPluginServer,
  getPluginPort,
  isPluginRunning,
} from '../utils/plugin-process-manager.js';
import { withPluginRuntimeOperation, markPluginRuntimeUnknown, getPluginRuntimeOwnership } from '../utils/plugin-runtime-owner.js';
import { createPluginDeletionParticipant } from '../utils/plugin-deletion-participant.js';

const router = express.Router();

function operationFailure(res, error, fallback, status = 500) {
  const code = error.code;
  return res.status(code === 'plugin_runtime_owned' ? 409 : code === 'result_unknown' ? 503 : status).json({
    success: false, error: fallback, details: error.message,
    ...(code ? { code } : {}),
    ...(code === 'result_unknown' ? { result: { status: 'result_unknown', reason: error.message } } : {}),
  });
}

// Installation is owned by plugin-loader; this route reports only whether
// the optional server process became effective in the current runtime.
function pluginActivationReceipt({ server, running, error } = {}) {
  if (error?.code === 'result_unknown') return {
    status: 'result_unknown', restartRequired: true, reason: error.message,
  };
  if (!server || running) return { status: 'published', restartRequired: false };
  return {
    status: 'deferred',
    restartRequired: true,
    deferredUntil: 'next-runtime',
    ...(error ? { reason: typeof error?.message === 'string' ? error.message : String(error) } : {}),
  };
}

function publishedPluginResponse(res, manifest, running, activationError) {
  if (activationError?.code === 'result_unknown') {
    const reason = markPluginRuntimeUnknown({ name: manifest.name, stage: 'published-plugin-start', error: activationError });
    return res.status(503).json({ success: false, plugin: manifest, code: 'result_unknown',
      publication: { status: 'published' }, result: { status: 'result_unknown', reason },
      activation: pluginActivationReceipt({ server: manifest.server, running, error: activationError }) });
  }
  return res.status(activationError ? 202 : 200).json({ success: true, plugin: manifest,
    activation: pluginActivationReceipt({ server: manifest.server, running, error: activationError }) });
}

// GET / — List all installed plugins (includes server running status)
router.get('/', (req, res) => {
  try {
    const plugins = scanPlugins().map(p => ({
      ...p,
      serverRunning: p.server ? isPluginRunning(p.name) : false,
    }));
    res.json({ plugins, runtimeOwnership: getPluginRuntimeOwnership() });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:34", err);
    res.status(500).json({ error: 'Failed to scan plugins', details: err.message });
  }
});

// GET /:name/manifest — Get single plugin manifest
router.get('/:name/manifest', (req, res) => {
  try {
    if (!/^[a-zA-Z0-9_-]+$/.test(req.params.name)) {
      return res.status(400).json({ error: 'Invalid plugin name' });
    }
    const plugins = scanPlugins();
    const plugin = plugins.find(p => p.name === req.params.name);
    if (!plugin) {
      return res.status(404).json({ error: 'Plugin not found' });
    }
    res.json(plugin);
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:51", err);
    res.status(500).json({ error: 'Failed to read plugin manifest', details: err.message });
  }
});

// GET /:name/assets/* — Serve plugin static files
router.get('/:name/assets/*', (req, res) => {
  const pluginName = req.params.name;
  if (!/^[a-zA-Z0-9_-]+$/.test(pluginName)) {
    return res.status(400).json({ error: 'Invalid plugin name' });
  }
  const assetPath = req.params[0];

  if (!assetPath) {
    return res.status(400).json({ error: 'No asset path specified' });
  }

  const resolvedPath = resolvePluginAssetPath(pluginName, assetPath);
  if (!resolvedPath) {
    return res.status(404).json({ error: 'Asset not found' });
  }

  try {
    const stat = fs.statSync(resolvedPath);
    if (!stat.isFile()) {
      return res.status(404).json({ error: 'Asset not found' });
    }
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:78", __pilotdeckCaught);
    return res.status(404).json({ error: 'Asset not found' });
  }

  const contentType = mime.lookup(resolvedPath) || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);
  // Prevent CDN/proxy caching of plugin assets so updates take effect immediately
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const stream = fs.createReadStream(resolvedPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to read asset' });
    } else {
      res.end();
    }
  });
  stream.pipe(res);
});

// PUT /:name/enable — Toggle plugin enabled/disabled (starts/stops server if applicable)
router.put('/:name/enable', async (req, res) => {
  try {
    const { enabled } = req.body;
    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: '"enabled" must be a boolean' });
    }

    return await withPluginRuntimeOperation(req.params.name, async () => {
      const plugin = scanPlugins().find(p => p.name === req.params.name);
      if (!plugin) return res.status(404).json({ error: 'Plugin not found' });
      // Start or stop the plugin server as needed
      let activationError;
      if (plugin.server) {
        if (enabled && !isPluginRunning(plugin.name)) {
          const pluginDir = getPluginDir(plugin.name);
          if (pluginDir) {
            try {
              await startPluginServer(plugin.name, pluginDir, plugin.server);
            } catch (err) {
              activationError = err;
              console.error(`[Plugins] Failed to start server for "${plugin.name}":`, err.message);
            }
          }
        } else if (!enabled && isPluginRunning(plugin.name)) {
          try {
            await stopPluginServer(plugin.name);
          } catch (err) {
            activationError = err;
            console.error(`[Plugins] Failed to stop server for "${plugin.name}":`, err.message);
          }
        }
      }

      const running = plugin.server ? isPluginRunning(plugin.name) : false;
      if (activationError) {
        if (activationError.code === 'result_unknown') {
          const reason = markPluginRuntimeUnknown({ name: plugin.name, stage: enabled ? 'start' : 'stop', error: activationError });
          return operationFailure(res, Object.assign(new Error(reason), { code: 'result_unknown' }), 'Plugin runtime transition is unconfirmed');
        }
        const persisted = getPluginsConfig()[req.params.name];
        return res.status(503).json({ success: false, name: req.params.name,
          enabled: persisted?.enabled !== false,
          runtime: { serverRunning: running },
          activation: pluginActivationReceipt({ server: plugin.server, running: false, error: activationError }) });
      }
      try {
        updatePluginsConfig(config => ({
          ...config, [req.params.name]: { ...config[req.params.name], enabled },
        }));
      } catch (error) {
        const reason = markPluginRuntimeUnknown({ name: plugin.name, stage: 'enable-config', error });
        return res.status(503).json({ success: false, name: plugin.name, code: 'result_unknown',
          result: { status: 'result_unknown', reason },
          runtime: { serverRunning: running }, configuration: { status: 'result_unknown' },
          activation: { status: 'deferred', restartRequired: true, deferredUntil: 'next-runtime', reason } });
      }
      return res.json({ success: true, name: req.params.name, enabled,
        activation: pluginActivationReceipt({ server: plugin.server, running }) });
    });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:134", err);
    operationFailure(res, err, 'Failed to update plugin');
  }
});

// POST /install — Install plugin from git URL
router.post('/install', async (req, res) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: '"url" is required and must be a string' });
    }

    // Basic URL validation
    if (!url.startsWith('https://') && !url.startsWith('git@')) {
      return res.status(400).json({ error: 'URL must start with https:// or git@' });
    }

    return await withPluginRuntimeOperation('*install', async () => {
      const manifest = await installPluginFromGit(url);

      // Auto-start the server if the plugin has one (enabled by default).
      // Installation remains published when activation is deferred.
      let activationError;
      if (manifest.server) {
        const pluginDir = getPluginDir(manifest.name);
        if (pluginDir) {
          try {
            await startPluginServer(manifest.name, pluginDir, manifest.server);
          } catch (err) {
            activationError = err;
            console.error(`[Plugins] Failed to start server for "${manifest.name}":`, err.message);
          }
        }
      }

      const running = manifest.server ? isPluginRunning(manifest.name) : false;
      return publishedPluginResponse(res, manifest, running, activationError);
    });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:167", err);
    operationFailure(res, err, 'Failed to install plugin', 400);
  }
});

// POST /:name/update — Pull latest from git (restarts server if running)
router.post('/:name/update', async (req, res) => {
  try {
    const pluginName = req.params.name;

    if (!/^[a-zA-Z0-9_-]+$/.test(pluginName)) {
      return res.status(400).json({ error: 'Invalid plugin name' });
    }

    return await withPluginRuntimeOperation(pluginName, async () => {
      const wasRunning = isPluginRunning(pluginName);
      if (wasRunning) await stopPluginServer(pluginName);

      const manifest = await updatePluginFromGit(pluginName);

      // Restart server if it was running before the update.
      let activationError;
      if (wasRunning && manifest.server) {
        const pluginDir = getPluginDir(pluginName);
        if (pluginDir) {
          try {
            await startPluginServer(pluginName, pluginDir, manifest.server);
          } catch (err) {
            activationError = err;
            console.error(`[Plugins] Failed to restart server for "${pluginName}":`, err.message);
          }
        }
      }

      const running = manifest.server ? isPluginRunning(pluginName) : false;
      return publishedPluginResponse(res, manifest, running, activationError);
    });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:201", err);
    operationFailure(res, err, 'Failed to update plugin', 400);
  }
});

// ALL /:name/rpc/* — Proxy requests to plugin's server subprocess
router.all('/:name/rpc/*', async (req, res) => {
  const pluginName = req.params.name;
  const rpcPath = req.params[0] || '';

  if (!/^[a-zA-Z0-9_-]+$/.test(pluginName)) {
    return res.status(400).json({ error: 'Invalid plugin name' });
  }

  let closed = false;
  let proxyReq;
  let proxyRes;
  const retire = () => {
    if (closed) return;
    closed = true;
    req.off('aborted', retire);
    res.off('close', retire);
    res.off('error', retire);
    res.off('finish', retire);
    proxyRes?.destroy();
    proxyReq?.destroy();
  };
  req.once('aborted', retire);
  res.once('close', retire);
  res.once('error', retire);
  res.once('finish', retire);
  if (req.aborted || res.destroyed || res.writableEnded) { retire(); return; }

  let port;
  try {
    port = await withPluginRuntimeOperation(pluginName, async () => {
      // Recheck configuration after admission, even for an existing process.
      const plugin = scanPlugins().find(p => p.name === pluginName);
      if (!plugin || !plugin.server) throw new Error('Plugin server is not running');
      if (!plugin.enabled) throw new Error('Plugin is disabled');
      const existing = getPluginPort(pluginName);
      if (existing) return existing;
      const pluginDir = path.join(getPluginsDir(), plugin.dirName);
      return startPluginServer(pluginName, pluginDir, plugin.server);
    });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:229", err);
      if (closed) return;
      return operationFailure(res, err, 'Plugin server failed to start', 503);
  }
  if (closed) return;

  // Inject configured secrets as headers
  const config = getPluginsConfig();
  const pluginConfig = config[pluginName] || {};
  const secrets = pluginConfig.secrets || {};

  const headers = {
    'content-type': req.headers['content-type'] || 'application/json',
  };

  // Add per-plugin user-configured secrets as X-Plugin-Secret-* headers
  for (const [key, value] of Object.entries(secrets)) {
    headers[`x-plugin-secret-${key.toLowerCase()}`] = String(value);
  }

  // Reconstruct query string
  const qs = req.url.includes('?') ? '?' + req.url.split('?').slice(1).join('?') : '';

  const options = {
    hostname: '127.0.0.1',
    port,
    path: `/${rpcPath}${qs}`,
    method: req.method,
    headers,
  };

  const failProxy = (err) => {
    if (closed) return;
    if (!res.headersSent) {
      res.status(502).json({ error: 'Plugin server error', details: err.message });
    } else {
      res.end();
    }
    retire();
  };
  try {
    proxyReq = http.request(options, (response) => {
      if (closed) { response.destroy(); return; }
      proxyRes = response;
      proxyRes.on('error', failProxy);
      proxyRes.on('aborted', () => failProxy(new Error('Plugin response aborted')));
      res.writeHead(proxyRes.statusCode, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', failProxy);

    // Forward parsed JSON using framing rather than the truthiness of req.body.
    const hasBody = Number(req.headers['content-length']) > 0
      || req.headers['transfer-encoding'] !== undefined;
    if (hasBody && req.body !== undefined) {
      const bodyStr = JSON.stringify(req.body);
      proxyReq.setHeader('content-length', Buffer.byteLength(bodyStr));
      proxyReq.write(bodyStr);
    }

    proxyReq.end();
  } catch (error) {
    failProxy(error);
  }
});

// DELETE /:name - Hold the original Gateway permit through all mutations.
router.delete('/:name', async (req, res) => {
  try {
    const pluginName = req.params.name;

    // Validate name format to prevent path traversal
    if (!/^[a-zA-Z0-9_-]+$/.test(pluginName)) {
      return res.status(400).json({ error: 'Invalid plugin name' });
    }

    return await withPluginRuntimeOperation(pluginName, async () => {
      const operationId = randomUUID();
      const participant = createPluginDeletionParticipant(pluginName, operationId);
      if (!participant) return res.status(404).json({ success: false, error: 'Plugin not found' });
      const pluginDir = participant.pluginPath;
      let mutated = false;
      let deleted = false;
      const unknown = (error) => {
        const reason = markPluginRuntimeUnknown({ name: pluginName, stage: 'plugin-deletion', error });
        return res.status(503).json({ success: false, name: pluginName, code: 'result_unknown',
          result: { status: 'result_unknown', reason },
          deletion: { status: 'deferred', filesPreserved: !mutated, filesDeleted: deleted },
        });
      };
      try {
        const { getPilotDeckGateway } = await import('../pilotdeck-bridge.js');
        const gateway = await getPilotDeckGateway();
        if (typeof gateway?.beginPluginDeletion !== 'function' || typeof gateway?.finishPluginDeletion !== 'function') {
          return unknown(new Error('Gateway plugin deletion is unsupported.'));
        }
        const permit = await gateway.beginPluginDeletion({ version: 1, operationId, pluginName, pluginPath: pluginDir });
        if (permit?.version !== 1 || permit.status !== 'permitted' || permit.operationId !== operationId
          || permit.pluginName !== pluginName || permit.pluginPath !== pluginDir
          || typeof permit.permitId !== 'string' || !permit.permitId) {
          return unknown(new Error(permit?.reason || 'Gateway contribution drain is unconfirmed.'));
        }
        await participant.stop();
        // A disconnected caller may cancel only before any file/config mutation.
        if (req.aborted || res.destroyed) {
          participant.cancel();
          const finished = await gateway.finishPluginDeletion({ version: 1, operationId, permitId: permit.permitId, outcome: 'cancelled' });
          if (finished?.version !== 1 || finished.status !== 'released') {
            return unknown(new Error(finished?.reason || 'Gateway cancellation completion is unconfirmed.'));
          }
          participant.release();
          return;
        }
        // From here even a thrown filesystem operation may have partly succeeded.
        mutated = true;
        participant.commit();
        participant.confirm();
        deleted = true;
        const finished = await gateway.finishPluginDeletion({ version: 1, operationId, permitId: permit.permitId, outcome: 'deleted' });
        if (finished?.version !== 1 || finished.status !== 'released') {
          return unknown(new Error(finished?.reason || 'Gateway deletion completion is unconfirmed.'));
        }
        participant.release();
        return res.json({ success: true, name: pluginName, deletion: { status: 'deleted', filesDeleted: true } });
      } catch (error) {
        logUiServerCatch('plugins.preDeleteGateway', error);
        return unknown(error instanceof Error ? error : new Error(String(error)));
      }
    });
  } catch (err) {
      logUiServerCatch("ui.ui/server/routes/plugins.js:302", err);
    operationFailure(res, err, 'Failed to uninstall plugin', 400);
  }
});

export default router;
