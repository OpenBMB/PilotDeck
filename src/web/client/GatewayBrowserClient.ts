/**
 * Browser-friendly Gateway WebSocket client.
 *
 * Mirrors the protocol behavior of `src/gateway/client/GatewayWsClient.ts`
 * but uses only browser-safe globals (`WebSocket`, `crypto.randomUUID`,
 * `fetch`). Node 22+ exposes the same globals so this module is also used
 * by the parity / contract tests under `tests/web-ui-client/`.
 */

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
  /** How long to wait for `hello_ok` before failing. */
  helloTimeoutMs?: number;
};

/**
 * Subset of WebSocket we use. Allows test doubles in node without `ws`
 * package.
 */
export interface WebSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(
    type: "open" | "message" | "close" | "error",
    listener: (event: { data?: unknown; code?: number; reason?: string }) => void,
    options?: { once?: boolean },
  ): void;
}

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
  private readonly streams = new Map<string, AsyncEventQueue<WebGatewayEvent>>();
  private connectError?: Error;
  private closed = false;
  private helloResolve?: (hello: WebHelloOk) => void;
  private helloReject?: (error: Error) => void;

  constructor(private readonly options: GatewayBrowserClientOptions) {}

  /** True after `hello_ok` has been received. */
  get connected(): boolean {
    return this.hello !== undefined && !this.closed;
  }

  get serverInfo(): WebHelloOk["serverInfo"] | undefined {
    return this.hello?.serverInfo;
  }

  async connect(): Promise<WebHelloOk> {
    if (this.closed) {
      throw new Error("GatewayBrowserClient was closed.");
    }
    if (this.hello) {
      return this.hello;
    }
    const ws = this.openSocket();
    this.ws = ws;

    await waitForOpen(ws);

    ws.addEventListener("message", (event) => {
      this.handleMessage(typeof event.data === "string" ? event.data : String(event.data ?? ""));
    });
    ws.addEventListener("close", (event) => {
      this.handleClose(event.code, event.reason);
    });
    ws.addEventListener("error", () => {
      this.connectError ??= new Error("Gateway WebSocket error.");
    });

    ws.send(
      JSON.stringify({
        type: "hello",
        protocolVersion:
          this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION_WEB,
        clientName: this.options.clientName ?? "web",
        clientVersion: this.options.clientVersion ?? "0.1.0",
        token: this.options.token,
      }),
    );

    const timeoutMs = this.options.helloTimeoutMs ?? DEFAULT_HELLO_TIMEOUT_MS;
    return await this.waitForHello(timeoutMs);
  }

  request<T = unknown>(method: WebGatewayMethod, params: unknown): Promise<T> {
    this.ensureConnected();
    const id = this.newId();
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
      });
      this.send({ type: "request", id, method, params });
    });
  }

  stream(method: WebGatewayMethod, params: unknown): GatewayBrowserStream {
    this.ensureConnected();
    const id = this.newId();
    const queue = new AsyncEventQueue<WebGatewayEvent>();
    this.streams.set(id, queue);
    this.send({ type: "request", id, method, params });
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

  readWorkerFile(input: import("./protocol.js").WebReadWorkerFileInput) {
    return this.request<import("./protocol.js").WebReadWorkerFileResult>("read_worker_file", input);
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
    this.ws?.close();
    this.failPendingAndStreams(new Error("Gateway client closed."));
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

  private waitForHello(timeoutMs: number): Promise<WebHelloOk> {
    if (this.hello) return Promise.resolve(this.hello);
    if (this.connectError || this.closed) {
      return Promise.reject(
        this.connectError ?? new Error("Gateway WebSocket closed before hello."),
      );
    }
    return new Promise<WebHelloOk>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.helloResolve = undefined;
        this.helloReject = undefined;
        reject(new Error("Gateway hello timed out."));
      }, timeoutMs);
      this.helloResolve = (hello) => {
        clearTimeout(timer);
        this.helloResolve = undefined;
        this.helloReject = undefined;
        resolve(hello);
      };
      this.helloReject = (err) => {
        clearTimeout(timer);
        this.helloResolve = undefined;
        this.helloReject = undefined;
        reject(err);
      };
    });
  }

  private ensureConnected(): void {
    if (!this.hello) {
      throw new Error("GatewayBrowserClient: call connect() before requests.");
    }
    if (this.closed) {
      throw new Error("GatewayBrowserClient: client is closed.");
    }
  }

  private handleMessage(raw: string): void {
    let frame: WebGatewayFrame;
    try {
      frame = JSON.parse(raw) as WebGatewayFrame;
    } catch {
      return;
    }
    if ((frame as WebHelloOk).type === "hello_ok") {
      this.hello = frame as WebHelloOk;
      this.helloResolve?.(this.hello);
      return;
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
        stream.push(frame.event);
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

  private handleClose(code?: number, reason?: string): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    const error = new Error(
      `Gateway WebSocket closed (code=${code ?? "?"}${reason ? `, reason=${reason}` : ""}).`,
    );
    if (!this.hello) {
      this.connectError ??= error;
      this.helloReject?.(error);
    }
    this.failPendingAndStreams(error);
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

class AsyncEventQueue<T> implements AsyncIterable<T> {
  private readonly values: T[] = [];
  private readonly waiters: Array<{
    resolve: (result: IteratorResult<T>) => void;
    reject: (error: Error) => void;
  }> = [];
  private closed = false;
  private error?: Error;

  push(value: T): void {
    if (this.closed) {
      return;
    }
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter.resolve({ done: false, value });
      return;
    }
    this.values.push(value);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const waiter of this.waiters.splice(0)) {
      waiter.resolve({ done: true, value: undefined });
    }
  }

  fail(error: Error): void {
    this.closed = true;
    const waiters = this.waiters.splice(0);
    if (waiters.length === 0) {
      this.error = error;
      return;
    }
    for (const waiter of waiters) {
      waiter.reject(error);
    }
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: () => this.next(),
    };
  }

  private next(): Promise<IteratorResult<T>> {
    if (this.error) {
      const err = this.error;
      this.error = undefined;
      return Promise.reject(err);
    }
    const value = this.values.shift();
    if (value !== undefined) {
      return Promise.resolve({ done: false, value });
    }
    if (this.closed) {
      return Promise.resolve({ done: true, value: undefined as never });
    }
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }
}

function responseError(
  error: { code?: string; message?: string; details?: unknown } | undefined,
): Error {
  return Object.assign(new Error(error?.message ?? "Gateway request failed."), {
    code: error?.code ?? "gateway_request_failed",
    details: error?.details,
  });
}

function waitForOpen(ws: WebSocketLike): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const onOpen = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Failed to open Gateway WebSocket."));
    };
    function cleanup(): void {
      // Some implementations of WebSocket may not support removeEventListener
      // — we set listeners with `once` semantics to avoid leaks.
    }
    ws.addEventListener("open", onOpen, { once: true });
    ws.addEventListener("error", onError, { once: true });
  });
}
