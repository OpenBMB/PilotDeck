import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocketServer, type WebSocket } from "ws";
import { createPilotDeckClient } from "../../packages/sdk/src/index.js";
import { GatewayTransport } from "../../packages/sdk/src/transport.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import type { ModelRuntime } from "../../src/model/ModelRuntime.js";
import type { CanonicalModelEvent, CanonicalModelRequest, CanonicalModelResponse } from "../../src/model/protocol/canonical.js";
import type { ModelRuntimeOptions } from "../../src/model/streaming/streamModel.js";
import { DEFAULT_MODEL_CAPABILITIES } from "../../src/model/protocol/capabilities.js";
import { createProjectId } from "../../src/pilot/paths.js";
import type { SessionExecutionProvider } from "../../src/sandbox/SessionExecutionProvider.js";
import type { GatewayUserDialogStore } from "../../src/gateway/user-dialog/GatewayUserDialogStore.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

const publicClientFactory: typeof createPilotDeckClient = process.env.E_INSTALLED_SDK_ENTRY
  ? (await import(process.env.E_INSTALLED_SDK_ENTRY)).createPilotDeckClient : createPilotDeckClient;

export function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

export class ChainModel implements ModelRuntime {
  readonly requests: CanonicalModelRequest[] = [];
  constructor(readonly script: (request: CanonicalModelRequest, index: number, options?: ModelRuntimeOptions) => AsyncIterable<CanonicalModelEvent>) {}
  async *stream(request: CanonicalModelRequest, options?: ModelRuntimeOptions): AsyncIterable<CanonicalModelEvent> {
    yield { type: "request_started", provider: "test", model: "test" };
    yield { type: "message_start", role: "assistant" };
    if (!request.tools?.length) {
      yield { type: "text_delta", text: '{"title":"Fixed local SDK follow-up"}' };
      yield { type: "message_end", finishReason: "stop" };
      return;
    }
    this.requests.push(structuredClone(request));
    yield* this.script(request, this.requests.length, options);
  }
  async complete(): Promise<CanonicalModelResponse> {
    return { role: "assistant", content: [{ type: "text", text: "Fixed title" }], finishReason: "stop" };
  }
  getCapabilities() { return DEFAULT_MODEL_CAPABILITIES; }
  getMultimodal() { return { input: ["text" as const] }; }
  getProviderProtocol() { return "openai" as const; }
  getProviderBaseUrl() { return undefined; }
}

export async function* textResponse(text: string): AsyncIterable<CanonicalModelEvent> {
  yield { type: "text_delta", text };
  yield { type: "message_end", finishReason: "stop" };
}

export async function* toolResponse(name: string, input: Record<string, unknown>): AsyncIterable<CanonicalModelEvent> {
  const toolCall = { id: "followup-fixed-tool", name, input };
  yield { type: "tool_call_start", id: toolCall.id, name };
  yield { type: "tool_call_end", toolCall };
  yield { type: "message_end", finishReason: "tool_call" };
}

export async function createChainFixture(name: string, model: ChainModel, useProvider = true,
  dialogOptions: { userDialogStore?: GatewayUserDialogStore; sessionExecutionProvider?: SessionExecutionProvider;
    sessionExecutionProviderFactory?: (root: string) => SessionExecutionProvider } = {}) {
  const root = await mkdtemp(join(tmpdir(), `E-sdk-${name}-`));
  const pilotHome = join(root, "pilot-home");
  const registration = join(pilotHome, "projects", createProjectId(root));
  await mkdir(registration, { recursive: true });
  await writeFile(join(registration, ".cwd"), root);
  const config = `schemaVersion: 1
agent: { model: test/test, maxContextTokens: 32768, maxOutputTokens: 4096 }
router:
  enabled: true
  tokenSaver: { enabled: false }
  stats: { enabled: true, filePath: ${JSON.stringify(join(root, "router", "stats.json"))} }
extension:
  builtinPluginsEnabled: { funasr: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-fixture-only
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 32768, maxOutputTokens: 4096 }
`;
  await writeFile(join(root, "pilotdeck.yaml"), config);
  await writeFile(join(pilotHome, "pilotdeck.yaml"), config);
  const effects = { creates: 0, reads: 0, writes: 0, disposals: 0 };
  const workspaces: string[] = [];
  const provider: SessionExecutionProvider = {
    id: "E-followup-node-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(binding) {
      effects.creates++;
      const workspace = binding.storage.workspace;
      workspaces.push(workspace);
      await mkdir(workspace, { recursive: true });
      const native = createNodeExecutionWorldBundle({ projectRoot: workspace, sandboxMode: "danger-full-access" });
      const world = createExecutionWorldBundleWithOwner({ ...native, fs: { ...native.fs,
        async readFileInRange(...args) { effects.reads++; return native.fs.readFileInRange(...args); },
        async writeText(...args) { effects.writes++; return native.fs.writeText(...args); },
      } }, () => native.dispose());
      return { sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: workspace, world,
        async stop() { await world.dispose(); },
        async dispose() { effects.disposals++; await world.dispose(); } };
    },
    async dispose() {},
  };
  const clients: ReturnType<typeof createPilotDeckClient>[] = [];
  const selectedProvider = dialogOptions.sessionExecutionProviderFactory?.(join(root, "execution")) ?? dialogOptions.sessionExecutionProvider ?? provider;
  const transports: GatewayTransport[] = [];
  let local = createLocalGateway(localOptions());
  function localOptions() {
    return { projectRoot: root, pilotHome, fallbackProjectRoot: root, permissionTimeoutMs: 10_000,
      ...dialogOptions,
      ...(useProvider ? { sessionExecutionProvider: selectedProvider, sessionExecutionStorageRoot: join(root, "execution") } : {}),
      __testModelFactory: () => model, env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: "1" } };
  }
  const submitSockets = new Set<WebSocket>();
  let dropForkReply = false;
  let droppedForkReply = false;
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  server.on("connection", socket => new GatewayWsConnection({
    onMessage: handler => socket.on("message", data => {
      const message = data.toString();
      if (JSON.parse(message).method === "submit_turn") submitSockets.add(socket);
      handler(message);
    }),
    onClose: handler => socket.on("close", handler),
    sendText: message => {
      const frame = JSON.parse(message);
      if (dropForkReply && frame.type === "response" && frame.ok && frame.result?.newSessionKey) {
        dropForkReply = false;
        droppedForkReply = true;
        socket.terminate();
        return;
      }
      socket.send(message);
    }, close: (code, reason) => socket.close(code, reason),
  }, { token: "local-fixture", serverVersion: "local-source", gateway: local.gateway }));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `ws://127.0.0.1:${address.port}`;
  function client() {
    const value = publicClientFactory({ gatewayUrl: url, authToken: "local-fixture", projectKey: root, cwd: root });
    clients.push(value);
    return value;
  }
  return { root, pilotHome, model, effects, workspaces, client, gatewayUrl: url,
    dropNextForkReply() { dropForkReply = true; },
    get droppedForkReply() { return droppedForkReply; },
    get local() { return local; },
    entityTransport() { const value = new GatewayTransport({ url, token: "local-fixture" }); transports.push(value); return value; },
    disconnectSubmit() { assert.equal(submitSockets.size, 1); for (const socket of submitSockets) socket.terminate(); submitSockets.clear(); },
    async restart() {
      for (const value of clients) await value.close();
      for (const socket of server.clients) socket.terminate();
      await local.dispose();
      local = createLocalGateway(localOptions());
    },
    async artifact(value: unknown) {
      const dir = process.env.PILOTDECK_E_SDK_FOLLOWUP_ARTIFACT_DIR;
      if (dir) { await mkdir(dir, { recursive: true }); await writeFile(join(dir, `${name}.json`), JSON.stringify(value, null, 2)); }
    },
    async dispose() {
      for (const value of clients) await value.close();
      for (const transport of transports) transport.close();
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>(done => server.close(() => done()));
      await local.dispose();
      await rm(root, { recursive: true, force: true });
    } };
}

export function requestText(request: CanonicalModelRequest) {
  return request.messages.flatMap(message => message.content).flatMap(block => block.type === "text" ? [block.text] : []);
}
