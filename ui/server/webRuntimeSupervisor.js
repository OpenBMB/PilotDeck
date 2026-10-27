#!/usr/bin/env node
import { logUiServerCatch } from "./utils/catchLog.js";

import { existsSync, unlinkSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnManaged, stopProcessTree } from './utils/processTree.js';
import { fileURLToPath } from 'node:url';
import { readLocalSopConfig } from './localSopRuntime.mjs';
import {
  getRestartRequestFile,
  RESTART_EXIT_CODE,
} from './services/updateRuntime.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UI_ROOT = path.resolve(__dirname, '..');

export function normalizeSupervisorMode(value) {
  return value === 'dev' ? 'dev' : 'start-built';
}

export function resolveSupervisorConfigPath(value, baseCwd = process.cwd()) {
  const configuredPath = typeof value === 'string' ? value.trim() : '';
  return configuredPath ? path.resolve(baseCwd, configuredPath) : undefined;
}

export function getRuntimeCommands(mode, uiRoot = UI_ROOT) {
  const normalizedMode = normalizeSupervisorMode(mode);
  const repoRoot = path.resolve(uiRoot, '..');
  const commands = [
    {
      name: 'server',
      command: process.execPath,
      args: ['--import', 'tsx', path.join(uiRoot, 'server', 'index.js')],
      cwd: uiRoot,
      ipc: true,
      critical: true,
    },
  ];
  if (normalizedMode === 'dev') {
    commands.push({
      name: 'client',
      command: process.execPath,
      args: [path.join(uiRoot, 'node_modules', 'vite', 'bin', 'vite.js')],
      cwd: uiRoot,
      ipc: false,
      critical: true,
    });
  }
  commands.push({
    name: 'gateway',
    command: process.execPath,
    args: ['--import', 'tsx', path.join(repoRoot, 'src', 'cli', 'pilotdeck.ts'), 'server'],
    cwd: repoRoot,
    ipc: false,
    critical: false,
  });
  return commands;
}

export function waitForPort(port, host = '127.0.0.1', timeoutMs = 90_000) {
  return waitForPortUntil(port, host, timeoutMs);
}

function waitForPortUntil(port, host, timeoutMs, signal) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let socket;
    let retryTimer;
    let deadlineTimer;
    const releaseSocket = () => {
      const current = socket;
      socket = undefined;
      if (!current) return;
      current.off('connect', connected);
      current.off('error', failed);
      current.destroy();
    };
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(retryTimer);
      clearTimeout(deadlineTimer);
      signal?.removeEventListener('abort', aborted);
      releaseSocket();
      if (error) reject(error);
      else resolve();
    };
    const aborted = () => finish(signal.reason ?? new Error('Gateway readiness wait cancelled.'));
    const connected = () => finish();
    const failed = () => {
      releaseSocket();
      if (!settled) retryTimer = setTimeout(attempt, 250);
    };
    const attempt = () => {
      if (settled) return;
      try {
        socket = net.createConnection({ host, port });
        socket.once('connect', connected);
        socket.once('error', failed);
      } catch (error) { finish(error); }
    };
    signal?.addEventListener('abort', aborted, { once: true });
    if (signal?.aborted) { aborted(); return; }
    deadlineTimer = setTimeout(() => finish(new Error(`Timed out waiting for ${host}:${port}`)), timeoutMs);
    attempt();
  });
}

export function createRuntimeSupervisor({
  mode,
  env = process.env,
  spawnImpl = spawnManaged,
  stopProcessTreeImpl = stopProcessTree,
  waitForPortImpl = waitForPort,
  exists = existsSync,
  unlink = unlinkSync,
  cwd = UI_ROOT,
  requestFile = getRestartRequestFile({ env: { ...env, PILOTDECK_RESTART_MODE: mode } }),
  platform = process.platform,
  log = console.log,
  error = console.error,
  exit = process.exit,
  processLike = process,
  localSopConfig = readLocalSopConfig,
} = {}) {
  const normalizedMode = normalizeSupervisorMode(mode);
  const commandSpecs = getRuntimeCommands(normalizedMode, cwd);
  const specByName = new Map(commandSpecs.map((spec) => [spec.name, spec]));
  const children = new Map();
  const closedChildren = new WeakSet();
  const childStops = new Map();
  const retiringChildren = new Set();
  const processExitEvent = (child) => child[Symbol.for('pilotdeck.processScope')] ? 'managed-exit' : 'close';
  const readinessControllers = new Map();
  const sopStartupTimers = new Map();
  const clearSopStartup = (child) => {
    clearTimeout(sopStartupTimers.get(child));
    sopStartupTimers.delete(child);
  };
  const cancelReadiness = (child) => {
    const controller = readinessControllers.get(child);
    readinessControllers.delete(child);
    controller?.abort();
  };
  const gatewayPort = Number.parseInt(env.PILOTDECK_GATEWAY_PORT || '18789', 10);
  const runtimeEnv = {
    ...env,
    PILOTDECK_RESTART_MODE: normalizedMode,
    PILOTDECK_RESTART_SUPERVISOR: '1',
    PILOTDECK_RESTART_REQUEST_FILE: requestFile,
    PILOTDECK_RUNTIME_SUPERVISED: '1',
  };
  const configPath = resolveSupervisorConfigPath(env.PILOTDECK_CONFIG_PATH);
  if (configPath) runtimeEnv.PILOTDECK_CONFIG_PATH = configPath;
  else delete runtimeEnv.PILOTDECK_CONFIG_PATH;
  let configuration = null;
  let stopping = false;
  let handlingCriticalExit = false;
  let gatewayStopPromise = null;
  let gatewayStarting = false;
  let shutdownSignal = null;
  let sopStarting = false;
  let stopPromise;
  let criticalExitPromise;
  const reportStopFailure = (failure) => {
    logUiServerCatch('ui.server.supervisor.stop_failed', failure);
    error(`[runtime-supervisor] Process cleanup is unconfirmed: ${failure instanceof Error ? failure.message : String(failure)}`);
    sendGatewayState('error', 'Runtime process cleanup could not be confirmed.');
  };

  const sendGatewayState = (state, gatewayError) => {
    const server = children.get('server');
    if (!server || typeof server.send !== 'function' || server.connected === false) return;
    try {
      server.send({
        type: 'pilotdeck:gateway-state',
        state,
        ...(gatewayError ? { error: gatewayError } : {}),
      });
    } catch (sendError) {
      logUiServerCatch("ui.ui/server/webRuntimeSupervisor.js:128", sendError);
      error(`[runtime-supervisor] Failed to publish Gateway state: ${sendError.message}`);
    }
  };

  const spawnProcess = (name) => {
    const spec = specByName.get(name);
    if (!spec) throw new Error(`Unknown runtime process: ${name}`);
    const child = spawnImpl(spec.command, spec.args, {
      cwd: spec.cwd,
      stdio: spec.ipc ? ['inherit', 'inherit', 'inherit', 'ipc'] : ['inherit', 'inherit', 'inherit'],
      env: { ...runtimeEnv, ...(name === 'gateway' ? { PILOTDECK_KM_MANAGED_BY_WEB: '1' } : {}) },
      windowsHide: platform === 'win32',
    });
    child.once('close', () => closedChildren.add(child));
    children.set(name, child);
    return { child, spec };
  };

  const stopChild = (name, signal = 'SIGTERM') => {
    const child = children.get(name);
    if (!child) return Promise.resolve();
    if (childStops.has(child)) return childStops.get(child);
    cancelReadiness(child);
    clearSopStartup(child);
    retiringChildren.add(child);
    const pending = child[Symbol.for('pilotdeck.processScope')]
      ? Promise.resolve().then(() => stopProcessTreeImpl(child, { graceMs: name === 'server' ? 20_000 : 3_000 }))
      : new Promise((resolveStop, rejectStop) => {
      if (closedChildren.has(child) || child.exitCode != null || child.signalCode != null) { resolveStop(); return; }
      let settled = false;
      let timer;
      let forceExitTimer;
      const finish = (failed, error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(forceExitTimer);
        child.off('close', closed);
        if (failed) rejectStop(error); else resolveStop();
      };
      const closed = () => finish(false);
      timer = setTimeout(() => {
        try { if (child.exitCode == null && child.signalCode == null) child.kill('SIGKILL'); }
        catch (error) { finish(true, error); return; }
        forceExitTimer = setTimeout(() => finish(true, Object.assign(new Error(`Exit of ${name} could not be confirmed.`), { reason: 'processStopFailed' })), 1_000);
      }, name === 'server' ? 20_000 : 3_000);
      child.once('close', closed);
      try { if (!child.killed) child.kill(signal); }
      catch (error) { finish(true, error); }
    });
    const owned = pending.then(() => {
      if (children.get(name) === child) children.delete(name);
      retiringChildren.delete(child);
      childStops.delete(child);
    });
    childStops.set(child, owned);
    return owned;
  };

  const stopAll = async (signal = 'SIGTERM') => {
    const failures = [];
    // Keep dependencies alive until their later-acquired consumers finish cleanup.
    for (const name of [...children.keys()].reverse()) {
      try { await stopChild(name, signal); }
      catch (failure) { failures.push(failure); }
    }
    if (gatewayStopPromise) {
      try { await gatewayStopPromise; }
      catch (failure) { if (!failures.includes(failure)) failures.push(failure); }
    }
    if (failures.length === 1) throw failures[0];
    if (failures.length) throw new AggregateError(failures, 'Runtime processes could not be stopped.');
  };

  const stopGateway = (signal = 'SIGTERM') => {
    if (!children.has('gateway')) return gatewayStopPromise ?? Promise.resolve();
    gatewayStopPromise = stopChild('gateway', signal).finally(() => {
      gatewayStopPromise = null;
    });
    return gatewayStopPromise;
  };

  const startGateway = () => {
    if (configuration?.state !== 'ready' || stopping || gatewayStarting) return;
    if (gatewayStopPromise) {
      void gatewayStopPromise.then(() => startGateway(), reportStopFailure);
      return;
    }
    if (children.has('gateway')) return;
    let launched;
    gatewayStarting = true;
    try {
      sendGatewayState('starting');
      if (configuration?.state !== 'ready' || stopping || children.has('gateway')) return;
      launched = spawnProcess('gateway');
    } catch (spawnError) {
      logUiServerCatch('ui.server.supervisor.gateway_launch', spawnError);
      const detail = `Failed to start Gateway: ${spawnError instanceof Error ? spawnError.message : String(spawnError)}`;
      error(`[runtime-supervisor] ${detail}`);
      sendGatewayState('error', detail);
      return;
    } finally {
      gatewayStarting = false;
    }
    const { child } = launched;
    const readinessController = new AbortController();
    readinessControllers.set(child, readinessController);
    let reportedFailure = false;

    child.once('error', (spawnError) => {
      cancelReadiness(child);
      if (children.get('gateway') !== child || stopping || retiringChildren.has(child)) return;
      reportedFailure = true;
      const detail = `Failed to start Gateway: ${spawnError.message}`;
      error(`[runtime-supervisor] ${detail}`);
      sendGatewayState('error', detail);
      void stopGateway().catch(reportStopFailure);
    });
    child.once(processExitEvent(child), (code, signal) => {
      cancelReadiness(child);
      if (children.get('gateway') !== child || retiringChildren.has(child)) return;
      if (stopping || reportedFailure) return;
      const detail = `Gateway exited code=${code ?? 'null'} signal=${signal ?? 'null'}`;
      error(`[runtime-supervisor] ${detail}`);
      sendGatewayState('error', detail);
      void stopGateway().catch(reportStopFailure);
    });

    const readiness = waitForPortImpl === waitForPort
      ? waitForPortUntil(gatewayPort, '127.0.0.1', 90_000, readinessController.signal)
      : waitForPortImpl(gatewayPort, '127.0.0.1', 90_000);
    readiness
      .then(() => {
        if (children.get('gateway') === child && !retiringChildren.has(child) && !reportedFailure) {
          log(`[runtime-supervisor] Gateway ready on 127.0.0.1:${gatewayPort}`);
          sendGatewayState('ready');
        }
      })
      .catch((waitError) => { logUiServerCatch("ui/server/webRuntimeSupervisor.js:216", waitError);
        if (readinessController.signal.aborted || children.get('gateway') !== child) return;
        reportedFailure = true;
        void stopGateway().catch(reportStopFailure);
        const detail = waitError instanceof Error ? waitError.message : String(waitError);
        error(`[runtime-supervisor] Gateway failed readiness check: ${detail}`);
        sendGatewayState('error', detail);
      }).finally(() => readinessControllers.delete(child));
  };

  const handleServerMessage = (message) => {
    if (message?.type === 'pilotdeck:configuration-state' && message.configuration) {
      configuration = message.configuration;
      if (configuration.state === 'ready') {
        startGateway();
      } else {
        void stopGateway().catch(reportStopFailure);
        sendGatewayState('stopped');
      }
      return;
    }
    if (message?.type === 'pilotdeck:retry-gateway' && configuration?.state === 'ready') {
      startGateway();
    }
  };

  const handleCriticalExit = (code, signal) => {
    if (handlingCriticalExit) return criticalExitPromise;
    handlingCriticalExit = true;
    stopping = true;
    let resolveCriticalExit;
    let rejectCriticalExit;
    criticalExitPromise = new Promise((resolve, reject) => {
      resolveCriticalExit = resolve;
      rejectCriticalExit = reject;
    });
    void (async () => {
    await stopAll();

    if (shutdownSignal) {
      exit(shutdownSignal === 'SIGINT' ? 0 : 1);
      return;
    }

    if (exists(requestFile)) {
      try {
        unlink(requestFile);
      } catch (unlinkError) {
      logUiServerCatch("ui.ui/server/webRuntimeSupervisor.js:261", unlinkError);
        error(`[runtime-supervisor] Failed to consume restart request: ${unlinkError.message}`);
        exit(1);
        return;
      }
      log(`[runtime-supervisor] Restart requested; relaunching ${normalizedMode} runtime...`);
      handlingCriticalExit = false;
      startRuntime();
      return;
    }

    if (code === RESTART_EXIT_CODE) {
      error('[runtime-supervisor] Restart exit code received without a restart request file.');
    }
    exit(typeof code === 'number' ? code : (signal ? 1 : 0));
    })().then(resolveCriticalExit, rejectCriticalExit);
    return criticalExitPromise;
  };

  const startWeb = () => {
    try {
    const { child: server } = spawnProcess('server');
    const onServerMessage = (message) => {
      if (children.get('server') === server && !retiringChildren.has(server) && !stopping) handleServerMessage(message);
    };
    server.on('message', onServerMessage);
    server.once(processExitEvent(server), () => server.off('message', onServerMessage));
    if (normalizedMode === 'dev') spawnProcess('client');

    for (const name of normalizedMode === 'dev' ? ['server', 'client'] : ['server']) {
      const child = children.get(name);
      child.once('error', (spawnError) => {
        if (children.get(name) !== child || stopping || retiringChildren.has(child) || handlingCriticalExit) return;
        error(`[runtime-supervisor] Failed to start ${name}: ${spawnError.message}`);
        void handleCriticalExit(1, null).catch(reportStopFailure);
      });
      child.once(processExitEvent(child), (code, signal) => {
        if (children.get(name) !== child || stopping || handlingCriticalExit) return;
        void handleCriticalExit(code, signal).catch(reportStopFailure);
      });
    }
    } catch (spawnError) {
      logUiServerCatch('ui.server.supervisor.web_launch', spawnError);
      error(`[runtime-supervisor] Failed to start web runtime: ${spawnError instanceof Error ? spawnError.message : String(spawnError)}`);
      void handleCriticalExit(1, null).catch(reportStopFailure);
    }
  };

  const startRuntime = () => {
    stopping = false;
    configuration = null;
    let local;
    try { local = localSopConfig(runtimeEnv); }
    catch (configError) {
      error(`[runtime-supervisor] ${configError.message}`);
      void handleCriticalExit(1, null).catch(reportStopFailure);
      return;
    }
    if (!local) { startWeb(); return; }
    sopStarting = true;
    specByName.set('sop', { name: 'sop', command: process.execPath,
      args: [path.join(cwd, 'server', 'localSopRuntime.mjs')], cwd: path.resolve(cwd, '..'), ipc: true, critical: true });
    let child;
    try { ({ child } = spawnProcess('sop')); }
    catch (spawnError) {
      logUiServerCatch('ui.server.supervisor.sop_launch', spawnError);
      error(`[runtime-supervisor] Failed to start Local SOP Runtime: ${spawnError instanceof Error ? spawnError.message : String(spawnError)}`);
      void handleCriticalExit(1, null).catch(reportStopFailure);
      return;
    }
    const timer = setTimeout(() => {
      if (children.get('sop') === child && sopStarting && !stopping) {
        error('[runtime-supervisor] Local SOP Runtime startup timed out.');
        void handleCriticalExit(1, null).catch(reportStopFailure);
      }
    }, 300_000);
    sopStartupTimers.set(child, timer);
    child.once('error', (spawnError) => {
      clearSopStartup(child);
      if (children.get('sop') !== child || stopping) return;
      error(`[runtime-supervisor] Local SOP Runtime failed: ${spawnError.message}`);
      void handleCriticalExit(1, null).catch(reportStopFailure);
    });
    child.once(processExitEvent(child), (code, signal) => {
      clearSopStartup(child);
      if (children.get('sop') !== child || stopping) return;
      error('[runtime-supervisor] Local SOP Runtime exited; stopping PD.');
      void handleCriticalExit(code || 1, signal).catch(reportStopFailure);
    });
    child.on('message', (message) => {
      if (message?.type !== 'pilotdeck:sop-ready' || children.get('sop') !== child || !sopStarting || stopping) return;
      clearSopStartup(child);
      sopStarting = false;
      runtimeEnv.SOP_RUNTIME_PUBLISH_TOKEN = message.publishToken;
      startWeb();
    });
  };

  const stop = (signal) => {
    if (stopPromise) return stopPromise;
    shutdownSignal = signal;
    if (stopping) return criticalExitPromise ?? Promise.resolve();
    stopping = true;
    let resolveStop;
    let rejectStop;
    stopPromise = new Promise((resolve, reject) => {
      resolveStop = resolve;
      rejectStop = reject;
    });
    void stopAll(signal).then(() => exit(signal === 'SIGINT' ? 0 : 1)).then(resolveStop, rejectStop);
    return stopPromise;
  };

  const run = () => {
    processLike.on('SIGINT', () => void stop('SIGINT').catch(reportStopFailure));
    processLike.on('SIGTERM', () => void stop('SIGTERM').catch(reportStopFailure));
    startRuntime();
  };

  return {
    run,
    stop,
    startGateway,
    get child() {
      return children.get('server') ?? null;
    },
    get children() {
      return new Map(children);
    },
    requestFile,
    commandSpecs,
  };
}

export function runSupervisor(argv = process.argv.slice(2)) {
  const mode = normalizeSupervisorMode(argv[0]);
  const requestFile = getRestartRequestFile({
    env: { ...process.env, PILOTDECK_RESTART_MODE: mode },
    pid: process.pid,
    tmpdir: () => path.join(os.tmpdir(), 'pilotdeck'),
  });
  createRuntimeSupervisor({ mode, requestFile }).run();
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runSupervisor();
}
