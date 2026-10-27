import { readFileSync } from 'node:fs';
import { access, appendFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { startLocalKnowledgeRuntime } from '../../src/composition/localKnowledgeRuntime.mjs';

const { directory, python, port, scene } = JSON.parse(process.argv[2]);
const record = event => appendFile(join(directory, 'events'), event + '\n');
const transpile = path => ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace(/^#![^\n]*\n/, '').replace(/^import .*?;\n/gms, '');
const mainSource = transpile('src/cli/pilotdeck.ts').replace('await installGlobalProxy();', '')
  .replace(/main\(\)\.catch\([\s\S]*$/, '');
const bootstrapSource = transpile('src/cli/PilotDeckServerBootstrapBundle.ts').replace('export class ', 'class ');
const primary = new Error('native original CLI startup');
const config = { gateway: {}, agent: {}, model: {}, modules: { knowledge: {
  enabled: true, contract: 'knowledge-core/v1', endpoint: `http://127.0.0.1:${port}`,
  localRuntime: { python, dataDirectory: directory, startupTimeoutMs: 6000 },
} } };
const main = runInNewContext(`${bootstrapSource}\n${mainSource}\n;main`, {
  process, resolve, AbortController, console,
  logCaughtError(_site, _error, _classify, _data, handlers) { handlers?.warn?.(); },
  loadPilotConfig: () => ({ config }), resolvePilotHome: () => directory,
  createTelemetryCollector: () => ({ async shutdown() { await record('telemetry'); } }),
  RuntimeEntityStore: class {}, RuntimeObservation: class {},
  createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
  createLocalGateway: () => ({ gateway: {}, getPublicApprovals: () => ({}),
    ready: scene === 'gateway' ? Promise.reject(primary) : Promise.resolve(),
    configStore: { subscribe() { return () => {}; } },
    async dispose() { await record('gateway'); },
  }),
  ProjectAutomationBundle: class {
    getInitialGatewayOptions() { return {}; } attach() {}
    async start() {
      await record('automation-start');
      if (scene === 'automation-cancel' || scene === 'automation-error') {
        await record('held-stage');
        while (true) { try { await access(join(directory, 'stage-release')); break; } catch { await delay(10); } }
        if (scene === 'automation-error') throw primary;
      }
    }
    async stop() { await record('automation-stop'); }
  },
  ChannelAdapterBundle: class { async createStartupAdapters() {
    if (scene === 'adapters-cancel') {
      await record('held-stage');
      while (true) { try { await access(join(directory, 'stage-release')); break; } catch { await delay(10); } }
    }
    return {};
  } },
  async startPilotDeckServer() { await record('server-start'); throw new Error('cancelled CLI reached server startup'); },
  async startLocalKnowledgeRuntime(binding, options) {
    const runtime = await startLocalKnowledgeRuntime(binding, { ...options, env: { PATH: process.env.PATH }, log() {} });
    return { ...runtime, async stop() { await runtime.stop(); await record('knowledge-stopped'); } };
  },
});
try {
  await main(['server']);
} catch (error) {
  await record('failure:' + error.name + ':' + error.message);
  process.exitCode = 1;
}
