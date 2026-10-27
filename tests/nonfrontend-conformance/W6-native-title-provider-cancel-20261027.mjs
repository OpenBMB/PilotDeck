import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { createRequire } from 'node:module';

const candidate = process.env.W6_CANDIDATE_ROOT, root = process.env.W6_ARTIFACT_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const requireCandidate = createRequire(path.join(candidate, 'package.json'));
const { parse } = requireCandidate('yaml');
const { Dispatcher, getGlobalDispatcher, setGlobalDispatcher } = requireCandidate('undici');
const { createLocalGateway } = await load('cli/createLocalGateway.js');
const { createNativeSessionTitleProvider } = await load('session/title/SessionTitleGenerator.js');
const { TurnRunner } = await load('agent/turn/TurnRunner.js');
const { InMemoryTranscriptWriter } = await load('session/transcript/InMemoryTranscriptWriter.js');
const { SessionMetadataStore } = await load('session/metadata/SessionMetadataStore.js');
const originalDispatcher = getGlobalDispatcher(), source = new AbortController();
let sends = 0, local, runner, timer, providerStarted = false, providerSettled = false;
class OneSendDispatcher extends Dispatcher {
  dispatch(options, handler) {
    assert.equal(sends, 0, 'one provider request maximum');
    assert.equal(options.method, 'POST'); sends++;
    timer = setTimeout(() => source.abort(new DOMException('session_closed', 'AbortError')), 500);
    return originalDispatcher.dispatch(options, handler);
  }
}
try {
  const authorized = parseEnv(await fs.readFile('/Users/a1/Desktop/.env_test', 'utf8'));
  const key = (authorized.PILOTDECK_MODEL_API_KEY ?? authorized.OPENAI_API_KEY)?.trim();
  assert(key);
  const original = parse(await fs.readFile('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8')).model?.providers?.provider2;
  const model = 'claude-sonnet-5';
  assert(original?.models?.[model]); assert.equal(original.protocol, 'anthropic'); assert.equal(original.apiKey, key);
  const projectKey = path.join(root, 'project'); await fs.mkdir(projectKey);
  const config = { schemaVersion: 1, agent: { model: `w6/${model}`, maxContextTokens: 32768 },
    extension: { builtinPluginsEnabled: { funasr: false } },
    router: { enabled: true, tokenSaver: { enabled: false }, zeroUsageRetry: { enabled: false }, stats: { enabled: false } },
    model: { providers: { w6: { protocol: original.protocol, url: original.url, apiKey: '${W6_MODEL_API_KEY}', timeoutMs: 20000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { [model]: original.models[model] } } } } };
  const raw = JSON.stringify(config); assert(!raw.includes(key)); await fs.writeFile(path.join(projectKey, 'pilotdeck.yaml'), raw);
  local = createLocalGateway({ projectRoot: projectKey, pilotHome: path.join(root, 'pilot'), fallbackProjectRoot: projectKey,
    env: { PILOT_HOME: path.join(root, 'pilot'), PILOTDECK_CONFIG_PATH: path.join(projectKey, 'pilotdeck.yaml'),
      PILOTDECK_TELEMETRY_DISABLED: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', W6_MODEL_API_KEY: key } });
  await local.ready;
  const runtime = local.registry.resolve(projectKey);
  const native = createNativeSessionTitleProvider({ modelRuntime: runtime.model, agentModel: runtime.snapshot.config.agent.model });
  const transcript = new InMemoryTranscriptWriter(), metadata = new SessionMetadataStore({ transcript, sessionId: 'session' });
  const loop = { snapshotFileState: () => ({}), async *run(input) {
    if (!input.execution.abortSignal.aborted) await new Promise(done => input.execution.abortSignal.addEventListener('abort', done, { once: true }));
    return { messages: input.turn.messages, result: { type: 'aborted', sessionId: 'session', turnId: input.turn.turnId,
      stopReason: 'aborted_tools', usage: {}, permissionDenials: [], turns: 0,
      startedAt: new Date().toISOString(), completedAt: new Date().toISOString() } };
  } };
  runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
    { cwd: projectKey, transcriptPath: '', collectFileArtifacts: false }, { metadataStore: metadata, autoGenerateSessionTitle: true,
      sessionTitleProvider: { ...native, async generate(input) { providerStarted = true;
        try { return await native.generate(input); } finally { providerSettled = true; } } } });
  setGlobalDispatcher(new OneSendDispatcher());
  for await (const _event of runner.run({ sessionId: 'session', turnId: 'turn', messages: [], abortSignal: source.signal,
    input: { type: 'text', text: 'Inspect a session cancellation path.' } })) {}
  await runner.dispose();
  assert(source.signal.aborted); assert(providerStarted); assert(providerSettled); assert.equal(sends, 1);
  await local.dispose(); local = undefined;
  console.log(JSON.stringify({ status: 'PASS', candidate: process.env.W6_CANDIDATE_COMMIT, sends, retries: 0,
    modelFactoryOverride: false, providerFactoryOverride: false, transportResponseOverride: false,
    nativeTitleProvider: true, originalTurnRunnerDispose: true, providerSettled, aborted: source.signal.aborted,
    controlledLoop: true, fullSessionAssembly: false, credentialPersisted: false, independentAcceptance: false }));
} catch (error) {
  console.log(JSON.stringify({ status: 'FAILED', sends, providerStarted, providerSettled,
    failureName: error instanceof Error ? error.name : typeof error, failureCode: error?.code, rawErrorOmitted: true }));
  process.exitCode = 1;
} finally {
  clearTimeout(timer); source.abort();
  try { await runner?.dispose(); } catch { process.exitCode = 1; }
  try { await local?.dispose(); } catch { process.exitCode = 1; }
  setGlobalDispatcher(originalDispatcher);
}
