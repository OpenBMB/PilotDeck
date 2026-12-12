import { randomUUID } from "node:crypto";
import { AsyncQueue } from "../util/AsyncQueue.js";
import { connectSocket, type GatewayConnection } from "./connectSocket.js";
import { requestAppVersion } from "../../network/requestContext.js";
import type { GatewayEvent, GatewayTurnOptions } from "../protocol/types.js";
import type { GatewayWsClientName, WsEventFrame, WsGatewayMethod, WsHelloOk, WsNotificationFrame, WsResponseFrame } from "../protocol/frames.js";
import { PILOTDECK_GATEWAY_PROTOCOL_VERSION } from "../protocol/version.js";

export type GatewayWsNotificationHandler = (name: string, payload: unknown) => void;
export type GatewayWsDisconnectHandler = (error: Error) => void;

/**
 * Structured error preserving the server-side `code` (e.g.
 * `conflict`, `invalid_slug`, `not_found`, `validation_failed`) and
 * any extra payload like the validation report. Hosts use the `code`
 * to map back to UI affordances (HTTP status codes, retry hints,
 * etc.) instead of pattern-matching on the human-readable `message`.
 *
 * Plain `Error` is still thrown for transport-level failures (WS
 * closed, hello timeout, etc.) so callers can distinguish "the
 * gateway said no" from "the gateway is unreachable".
 */
export class GatewayRequestError extends Error {
  public readonly validation?: unknown;
  public readonly details?: unknown;
  constructor(public readonly code: string, message: string, extra?: { validation?: unknown; details?: unknown }) {
    super(message);
    this.name = "GatewayRequestError";
    if (extra?.validation !== undefined) {
      this.validation = extra.validation;
    }
    if (extra?.details !== undefined) {
      this.details = extra.details;
    }
  }
}

export type GatewayWsClientOptions = {
  url: string;
  token: string;
  clientName?: GatewayWsClientName;
  clientVersion?: string;
  protocolVersion?: string;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

export class GatewayWsClient {
  private readonly pending = new Map<string, PendingRequest>();
  private readonly streams = new Map<string, AsyncQueue<GatewayEvent>>();
  private readonly notificationHandlers: GatewayWsNotificationHandler[] = [];
  private readonly disconnectHandlers: GatewayWsDisconnectHandler[] = [];
  private ws?: WebSocket;
  private connection?: GatewayConnection<WsHelloOk>;
  private disconnectError?: Error;

  constructor(private readonly options: GatewayWsClientOptions) {}

  onNotification(handler: GatewayWsNotificationHandler): void {
    this.notificationHandlers.push(handler);
  }

  onDisconnect(handler: GatewayWsDisconnectHandler): void {
    if (this.disconnectError) {
      try {
        handler(this.disconnectError);
      } catch {
        // Disconnect observers must not crash the WebSocket client.
      }
      return;
    }
    this.disconnectHandlers.push(handler);
  }

  async connect(): Promise<WsHelloOk> {
    if (this.connection) return this.connection.ready;
    const ws = new WebSocket(this.options.url);
    this.ws = ws;
    this.disconnectError = undefined;
    this.connection = connectSocket<WsHelloOk>(ws, {
      timeoutMs: 10_000,
      hello: JSON.stringify({
        type: "hello",
        protocolVersion: this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION,
        clientName: this.options.clientName ?? "cli",
        clientVersion: this.options.clientVersion ?? requestAppVersion(),
        token: this.options.token,
      }),
      onMessage: (raw) => this.handleMessage(raw),
      onClose: (error) => {
        this.ws = undefined;
        this.connection = undefined;
        this.disconnectError = error;
        this.closePending(error);
        for (const handler of this.disconnectHandlers.splice(0)) {
          try {
            handler(error);
          } catch {
            // Disconnect observers must not crash the WebSocket client.
          }
        }
      },
    });
    return this.connection.ready;
  }

  request(method: WsGatewayMethod, params: unknown): Promise<unknown> {
    const id = randomUUID();
    const result = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
    try { this.send({ type: "request", id, method, params }); }
    catch (error) { this.pending.delete(id); throw error; }
    return result;
  }

  stream(method: WsGatewayMethod, params: unknown, options: GatewayTurnOptions = {}): AsyncIterable<GatewayEvent> {
    const id = randomUUID();
    const turn = method === "submit_turn" ? params as { sessionKey?: string; runId?: string } : undefined;
    const runId = turn ? turn.runId ?? randomUUID() : undefined;
    const onAbort = () => { void queue[Symbol.asyncIterator]().return?.().catch(() => undefined); };
    const queue = new AsyncQueue<GatewayEvent>(async () => {
      if (!this.streams.delete(id)) return;
      if (turn?.sessionKey && runId) {
        try { await this.request("abort_turn", { requestId: id, sessionKey: turn.sessionKey, runId, reason: "consumer_closed" }); }
        catch { /* Disconnect has already terminated the stream. */ }
      }
    }, () => options.signal?.removeEventListener("abort", onAbort));
    if (options.signal?.aborted) { queue.close(); return queue; }
    options.signal?.addEventListener("abort", onAbort, { once: true });
    this.streams.set(id, queue);
    try {
      this.send({ type: "request", id, method, params: turn ? { ...turn, runId } : params });
    } catch (error) {
      this.streams.delete(id);
      queue.close();
      throw error;
    }
    return queue;
  }

  close(): void {
    this.connection?.close();
  }

  private send(frame: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("Gateway WebSocket is not connected.");
    }
    this.ws.send(JSON.stringify(frame));
  }

  private handleMessage(message: string): WsHelloOk | undefined {
    const frame = JSON.parse(message) as WsHelloOk | WsResponseFrame | WsEventFrame | WsNotificationFrame;
    if (frame.type === "hello_ok") {
      return frame;
    }
    if (frame.type === "notification") {
      for (const handler of this.notificationHandlers) {
        try {
          handler(frame.name, frame.payload);
        } catch { /* notification handlers must not crash the client */ }
      }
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
        // Preserve the structured error envelope. The legacy contract
        // was `Error(message)`; we now also carry `code` and any extra
        // payload (e.g. `validation` for SkillValidationError) so
        // hosts can route on a stable identifier instead of parsing
        // the message string.
        pending.reject(responseError(frame.error));
      }
      return;
    }
    if (frame.type === "event") {
      const stream = this.streams.get(frame.id);
      if (!stream) {
        return;
      }
      if (!frame.final) {
        stream.enqueue(frame.event);
        return;
      }
      this.streams.delete(frame.id);
      stream.close();
    }
  }

  private closePending(error: Error): void {
    for (const pending of this.pending.values()) {
      pending.reject(error);
    }
    this.pending.clear();
    for (const stream of this.streams.values()) {
      stream.fail(error);
    }
    this.streams.clear();
  }
}

function responseError(envelope?: { code?: string; message?: string; validation?: unknown; details?: unknown }): GatewayRequestError {
  return new GatewayRequestError(
    envelope?.code ?? "gateway_request_failed",
    envelope?.message ?? "Gateway request failed.",
    envelope?.validation !== undefined || envelope?.details !== undefined
      ? { validation: envelope.validation, details: envelope.details }
      : undefined,
  );
}
