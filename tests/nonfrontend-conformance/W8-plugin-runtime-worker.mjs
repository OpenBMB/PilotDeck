import { createRequire, registerHooks } from 'node:module';
import fs from 'node:fs';
import { join } from 'node:path';
import { ChildProcess } from 'node:child_process';
import { startPluginServer, stopPluginServer, stopAllPlugins, startEnabledPluginServers, getPluginPort } from '../../ui/server/utils/plugin-process-manager.js';
import { uninstallPlugin } from '../../ui/server/utils/plugin-loader.js';
import { assertPluginRuntimeOwner, markPluginRuntimeUnknown, getPluginRuntimeOwnership } from '../../ui/server/utils/plugin-runtime-owner.js';
const express = createRequire(new URL('../../ui/package.json', import.meta.url))('express');
registerHooks({ load(url, context, nextLoad) {
  if (url.endsWith('/ui/server/pilotdeck-bridge.js')) return { format: 'module', shortCircuit: true,
    source: 'export async function getPilotDeckGateway() { throw Error("No Gateway in optional subprocess fixture"); }' };
  return nextLoad(url, context);
} });
const router = (await import('../../ui/server/routes/plugins.js')).default;

const rename = fs.renameSync;
const originalPath = process.env.PATH;
const originalKill = ChildProcess.prototype.kill;
let refusePluginSignals = false;
let startupSignalsOnly = false;
ChildProcess.prototype.kill = function (signal) {
  const pidFile = join(process.env.HOME, startupSignalsOnly ? 'startup.pid' : 'plugin.pid');
  if (refusePluginSignals && fs.existsSync(pidFile) && this.pid === Number(fs.readFileSync(pidFile, 'utf8'))) return false;
  return originalKill.call(this, signal);
};
fs.renameSync = function (from, to) {
  if (process.env.W8_CONFIG_FAILURE && to === join(process.env.HOME, '.pilotdeck/plugins.json')) {
    if (process.env.W8_CONFIG_FAILURE === 'after') rename(from, to);
    throw new Error('Injected configuration publication failure');
  }
  return rename(from, to);
};
const app = express();
app.use(express.json());
app.use('/plugins', router);
const server = app.listen(0, '127.0.0.1', () => process.send({ type: 'ready', port: server.address().port }));
process.on('message', async message => {
  try {
    if (message === 'startup-signals-refuse') {
      process.env.PATH = join(process.env.HOME, 'bin') + ':' + originalPath;
      refusePluginSignals = true;
      startupSignalsOnly = true;
    }
    if (message === 'stop-signals-refuse') refusePluginSignals = true;
    if (message === 'stop-signals-restore') {
      refusePluginSignals = false;
      process.kill(Number(fs.readFileSync(join(process.env.HOME, 'plugin.pid'), 'utf8')), 'SIGTERM');
    }
    if (message === 'spawn-unavailable') process.env.PATH = '/usr/bin:/bin';
    if (message === 'spawn-restore') process.env.PATH = originalPath;
    if (message.startsWith('fault:')) process.env.W8_CONFIG_FAILURE = message.slice(6);
    if (message === 'shutdown') {
      await stopAllPlugins();
      server.close(() => process.exit(0));
      return;
    }
    if (message === 'claim') assertPluginRuntimeOwner();
    if (message === 'start') await startPluginServer('fixture', join(process.env.HOME, '.pilotdeck/plugins/fixture'), 'server.mjs');
    if (message === 'uninstall') await uninstallPlugin('fixture');
    if (message === 'boot') await startEnabledPluginServers();
    if (message === 'stop-observe') {
      const stopping = stopPluginServer('fixture');
      process.send({ type: 'stopping', port: getPluginPort('fixture') });
      await stopping;
    }
    if (message === 'unknown-diagnostic-failure') {
      const file = join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite');
      const aside = file + '.test-held';
      rename(file, aside); fs.mkdirSync(file);
      try { markPluginRuntimeUnknown({ name: 'fixture', stage: 'test-diagnostic', error: new Error('injected unknown') }); }
      finally { fs.rmdirSync(file); rename(aside, file); }
    }
    process.send({ type: 'result', message, success: true, port: getPluginPort('fixture'), ownership: getPluginRuntimeOwnership() });
  } catch (error) { process.send({ type: 'result', message, code: error.code, error: error.message }); }
});
