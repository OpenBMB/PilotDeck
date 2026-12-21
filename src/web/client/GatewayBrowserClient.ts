/**
 * Browser-friendly Gateway WebSocket client.
 *
 * Mirrors the protocol behavior of `src/gateway/client/GatewayWsClient.ts`
 * but uses only browser-safe globals (`WebSocket`, `crypto.randomUUID`,
 * `fetch`). Node 22+ exposes the same globals so this module is also used
 * by the parity / contract tests under `tests/web-ui-client/`.
 */

import { AsyncQueue } from "../../gateway/util/AsyncQueue.js";
import { connectSocket, type GatewayConnection, type WebSocketLike } from "../../gateway/client/connectSocket.js";
export type { WebSocketLike } from "../../gateway/client/connectSocket.js";

import {
  PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB,
  type WebCancelSteerInput,
  type WebCancelSteerResult,
  type WebGatewayEvent,
  type WebGatewayFrame,
  type WebGatewayMethod,
  type WebHelloOk,
  type WebSteerTurnInput,
  type WebSteerTurnResult,
  type WebSubmitTurnInput,
} from "./protocol.js";

export type GatewayBrowserClientOptions = {
  url: string;
  token: string;
  clientName?: "web" | "test";
  clientVersion?: string;
  protocolVersion?: string;
  /** Override for tests — defaults to global `WebSocket`. */
  webSocketFactory?: (url: string) => WebSocketLike;
  /** Override for tests — defaults to `crypto.randomUUID`. */
  newId?: () => string;
  /** Deadline for opening the socket and receiving `hello_ok`. */
  helloTimeoutMs?: number;
};

export type GatewayBrowserStream = AsyncIterable<WebGatewayEvent>;

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

const DEFAULT_HELLO_TIMEOUT_MS = 5000;

export class GatewayBrowserClient {
  private ws?: WebSocketLike;
  private hello?: WebHelloOk;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly streams = new Map<string, AsyncQueue<WebGatewayEvent>>();
  private connection?: GatewayConnection<WebHelloOk>;
  private closed = false;

  constructor(private readonly options: GatewayBrowserClientOptions) {}

  /** True after `hello_ok` has been received. */
  get connected(): boolean {
    return this.hello !== undefined && !this.closed;
  }

  get serverInfo(): WebHelloOk["serverInfo"] | undefined {
    return this.hello?.serverInfo;
  }

  async connect(): Promise<WebHelloOk> {
    if (this.closed) throw new Error("GatewayBrowserClient was closed.");
    if (this.connection) return this.connection.ready;
    this.ws = this.openSocket();
    this.connection = connectSocket<WebHelloOk>(this.ws, {
      timeoutMs: this.options.helloTimeoutMs ?? DEFAULT_HELLO_TIMEOUT_MS,
      hello: JSON.stringify({
        type: "hello",
        protocolVersion: this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB,
        clientName: this.options.clientName ?? "web",
        clientVersion: this.options.clientVersion ?? "0.1.0",
        token: this.options.token,
      }),
      onMessage: (raw) => this.handleMessage(raw),
      onClose: (error) => {
        // A failed handshake releases this attempt. Only an established
        // connection or an explicit close() retires the client.
        if (this.hello) this.closed = true;
        this.ws = undefined;
        this.connection = undefined;
        this.failPendingAndStreams(error);
      },
    });
    return this.connection.ready;
  }

  request<T = unknown>(method: WebGatewayMethod, params: unknown): Promise<T> {
    this.ensureConnected();
    const id = this.newId();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
      try {
        this.send({ type: "request", id, method, params });
      } catch (error) {
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  stream(method: WebGatewayMethod, params: unknown): GatewayBrowserStream {
    this.ensureConnected();
    const id = this.newId();
    const turn = method === "submit_turn" ? params as WebSubmitTurnInput : undefined;
    const runId = turn ? turn.runId ?? this.newId() : undefined;
    const queue = new AsyncQueue<WebGatewayEvent>(async () => {
      if (!this.streams.delete(id) || !turn?.sessionKey || !runId) return;
      try {
        await this.request("abort_turn", { requestId: id, sessionKey: turn.sessionKey, runId, reason: "consumer_closed" });
      } catch { /* Disconnect already ended the stream. */ }
    });
    this.streams.set(id, queue);
    try {
      this.send({ type: "request", id, method, params: turn ? { ...turn, runId } : params });
    } catch (error) {
      this.streams.delete(id);
      throw error;
    }
    return queue;
  }

  submitTurn(input: WebSubmitTurnInput): GatewayBrowserStream {
    return this.stream("submit_turn", input);
  }

  steerTurn(input: WebSteerTurnInput): Promise<WebSteerTurnResult> {
    return this.request<WebSteerTurnResult>("steer_turn", input);
  }

  cancelSteer(input: WebCancelSteerInput): Promise<WebCancelSteerResult> {
    return this.request<WebCancelSteerResult>("cancel_steer", input);
  }

  /** Convenience helpers. */
  abortTurn(input: { sessionKey: string; runId?: string; reason?: string }): Promise<{ ok: boolean }> {
    return this.request<{ ok: boolean }>("abort_turn", input);
  }

  listSessions(input: { projectKey?: string; limit?: number; cursor?: string }) {
    return this.request<import("./protocol.js").WebListSessionsResult>(
      "list_sessions",
      input,
    );
  }

  newSession(input: {
    projectKey?: string;
    channelKey: import("./protocol.js").WebGatewayChannelKey;
    hint?: string;
  }) {
    return this.request<{ sessionKey: string }>("new_session", input);
  }

  resumeSession(input: { sessionKey: string }) {
    return this.request<{ sessionKey: string }>("resume_session", input);
  }

  closeSession(input: { sessionKey: string; reason?: string }) {
    return this.request<{ ok: boolean }>("close_session", input);
  }

  describeServer() {
    return this.request<import("./protocol.js").WebHelloOk["serverInfo"]>(
      "describe_server",
      {},
    );
  }

  projectFilesList(input: import("./protocol.js").WebProjectFilesListInput) {
    return this.request<import("./protocol.js").WebProjectFilesListResult>("project_files_list", input);
  }

  commandsList(input: import("./protocol.js").WebCommandsListInput) {
    return this.request<import("./protocol.js").WebCommandsListResult>("commands_list", input);
  }

  modelCatalogList(input: import("./protocol.js").WebModelCatalogListInput) {
    return this.request<import("./protocol.js").WebModelCatalogListResult>("model_catalog_list", input);
  }

  sessionModelGet(input: import("./protocol.js").WebSessionModelInput) {
    return this.request<import("./protocol.js").WebSessionModelResult>("session_model_get", input);
  }

  sessionModelSet(input: import("./protocol.js").WebSessionModelInput & { selection: import("./protocol.js").WebSessionModelSelection }) {
    return this.request<import("./protocol.js").WebSessionModelResult>("session_model_set", input);
  }

  sessionModelClear(input: import("./protocol.js").WebSessionModelInput) {
    return this.request<{ ok: boolean }>("session_model_clear", input);
  }

  getActiveTurnSnapshot(input: import("./protocol.js").WebActiveTurnSnapshotInput) {
    return this.request<import("./protocol.js").WebActiveTurnSnapshot>(
      "active_turn_snapshot",
      input,
    );
  }

  replaceLastTurn(input: import("./protocol.js").WebReplaceLastTurnInput) {
    return this.request<import("./protocol.js").WebReplaceLastTurnResult>("replace_last_turn", input);
  }

  finalizeLastTurnReplacement(input: import("./protocol.js").WebFinalizeLastTurnReplacementInput) {
    return this.request<import("./protocol.js").WebFinalizeLastTurnReplacementResult>(
      "finalize_last_turn_replacement",
      input,
    );
  }

  permissionDecide(input: import("./protocol.js").WebPermissionDecision) {
    return this.request<{ delivered: boolean }>("permission_decide", input);
  }

  grantSessionPermission(input: import("./protocol.js").WebSessionPermissionGrant) {
    return this.request<{ granted: boolean; entry?: string }>("grant_session_permission", input);
  }

  elicitationRespond(input: {
    sessionKey: string;
    requestId: string;
    answer: import("./protocol.js").WebElicitationAnswer;
  }) {
    return this.request<{ delivered: boolean }>("elicitation_respond", input);
  }

  readSessionMessages(
    input: import("./protocol.js").WebReadSessionMessagesInput,
  ) {
    return this.request<import("./protocol.js").WebReadSessionMessagesResult>(
      "read_session_messages",
      input,
    );
  }

  readSubagentMessages(
    input: import("./protocol.js").WebReadSubagentMessagesInput,
  ) {
    return this.request<import("./protocol.js").WebReadSubagentMessagesResult>(
      "read_subagent_messages",
      input,
    );
  }

  listProjects(): Promise<import("./protocol.js").WebListProjectsResult> {
    return this.request<import("./protocol.js").WebListProjectsResult>("list_projects", {});
  }

  describeProject(input: { projectKey: string }) {
    return this.request<import("./protocol.js").WebProjectSummary>("describe_project", input);
  }

  cronCreate(input: unknown) {
    return this.request<unknown>("cron_create", input);
  }
  cronList(input: unknown) {
    return this.request<unknown>("cron_list", input);
  }
  cronUpdate(input: unknown) {
    return this.request<unknown>("cron_update", input);
  }
  cronDelete(input: unknown) {
    return this.request<unknown>("cron_delete", input);
  }
  cronStop(input: unknown) {
    return this.request<unknown>("cron_stop", input);
  }

  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.connection?.close(new Error("Gateway client closed."));
  }

  // ---- internals ----------------------------------------------------------

  private openSocket(): WebSocketLike {
    if (this.options.webSocketFactory) {
      return this.options.webSocketFactory(this.options.url);
    }
    if (typeof WebSocket === "undefined") {
      throw new Error("WebSocket is not available in this environment.");
    }
    return new WebSocket(this.options.url) as unknown as WebSocketLike;
  }

  private send(frame: unknown): void {
    if (!this.ws || this.closed) {
      throw new Error("Gateway WebSocket is not connected.");
    }
    this.ws.send(JSON.stringify(frame));
  }

  private ensureConnected(): void {
    if (!this.hello) {
      throw new Error("GatewayBrowserClient: call connect() before requests.");
    }
    if (this.closed) {
      throw new Error("GatewayBrowserClient: client is closed.");
    }
  }

  private handleMessage(raw: string): WebHelloOk | undefined {
    const frame = JSON.parse(raw) as WebGatewayFrame;
    if (frame.type === "hello_ok") {
      this.hello = frame;
      return frame;
    }
    if (frame.type === "response") {
      const pending = this.pending.get(frame.id);
      if (!pending) {

        if (!frame.ok) {
          const stream = this.streams.get(frame.id);
          if (stream) {
            this.streams.delete(frame.id);
            stream.fail(responseError(frame.error));
          }
        }
        return;
      }
      this.pending.delete(frame.id);
      if (frame.ok) {
        pending.resolve(frame.result);
      } else {
        pending.reject(responseError(frame.error));
      }
      return;
    }
    if (frame.type === "event") {
      const stream = this.streams.get(frame.id);
      if (!stream) return;
      if (!frame.final) {
        stream.enqueue(frame.event);
        return;
      }
      // `final: true` is a synthetic stream-end marker emitted by
      // `GatewayWsConnection`. The real `turn_completed` (if any) was
      // already pushed by the agent stream above. Dropping the synthetic
      // payload prevents double-rendering — see
      // docs/old-ui-adaptation/01-old-ui-current-state/03-data-protocols-and-state.md
      // §175.
      this.streams.delete(frame.id);
      stream.close();
    }
  }

  private failPendingAndStreams(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();
    for (const stream of this.streams.values()) {
      stream.fail(error);
    }
    this.streams.clear();
  }

  private newId(): string {
    if (this.options.newId) {
      return this.options.newId();
    }
    const c =
      typeof globalThis !== "undefined" &&
      (globalThis as unknown as { crypto?: Crypto }).crypto;
    if (c && typeof c.randomUUID === "function") {
      return c.randomUUID();
    }
    return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

export async function readLocalGatewayToken(
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url),
  url = "/auth/local-token",
): Promise<string> {
  const response = await fetcher(url);
  if (!response.ok) {
    throw new Error(`Failed to read local token (HTTP ${response.status}).`);
  }
  const body = (await response.json()) as { token?: string };
  if (typeof body.token !== "string" || body.token.length === 0) {
    throw new Error("Local token endpoint returned an invalid body.");
  }
  return body.token;
}

function responseError(
  error: { code?: string; message?: string; details?: unknown } | undefined,
): Error {
  return Object.assign(new Error(error?.message ?? "Gateway request failed."), {
    code: error?.code ?? "gateway_request_failed",
    details: error?.details,
  });
}
