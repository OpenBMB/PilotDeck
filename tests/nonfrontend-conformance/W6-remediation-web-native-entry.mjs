import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { startLocalKnowledgeRuntime } from '../../src/composition/localKnowledgeRuntime.mjs';
import { runServerStartupBeforeListen, startServerAfterStartup } from '../../ui/server/services/server-startup.js';

const { directory, python, port, scene } = JSON.parse(process.argv[2]);
const source = readFileSync('ui/server/index.js', 'utf8');
const ast = ts.createSourceFile('index.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'startServer');
if (!declaration) throw new Error('Original startServer declaration missing');
process.env.PILOTDECK_SKIP_BROWSER_OPEN = '1';
delete process.env.PILOTDECK_KM_MANAGED_EXTERNALLY;
const originalFailure = new Error('native original Web listen failure');
const cleanupFailure = new Error('native original knowledge cleanup failure');
const startServer = runInNewContext(`${declaration.getText(ast)}\n;startServer`, {
  process, AbortController, path, __dirname: directory, fs: { existsSync: () => false }, console,
  c: { info: value => value, warn: value => value },
  DISPLAY_HOST: '127.0.0.1', VITE_PORT: 0, SERVER_PORT: 0, HOST: '127.0.0.1', server: {},
  startServerAfterStartup, runServerStartupBeforeListen,
  initializeDatabase() {}, ensureLocalUserWhenAuthDisabled() {}, configureWebPush() {},
  readModuleConfig: () => ({ modules: { knowledge: {
    enabled: true, contract: 'knowledge-core/v1', endpoint: `http://127.0.0.1:${port}`,
    localRuntime: { python, dataDirectory: directory, startupTimeoutMs: 5000 },
  } } }),
  async startLocalKnowledgeRuntime(binding, options) {
    const runtime = await startLocalKnowledgeRuntime(binding, { ...options, env: { PATH: process.env.PATH }, log() {} });
    return { ...runtime, async stop() {
      await runtime.stop();
      await writeFile(path.join(directory, 'physical-stop-returned'), String(runtime.pid));
      if (scene === 'cleanup') throw cleanupFailure;
    } };
  },
  async listenWithPortFallback() { throw originalFailure; },
});
await startServer();
