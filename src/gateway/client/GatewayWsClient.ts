import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import type { GatewayEvent } from "../protocol/types.js";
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
  private readonly streams = new Map<string, AsyncEventQueue<GatewayEvent>>();
  private readonly notificationHandlers: GatewayWsNotificationHandler[] = [];
  private readonly disconnectHandlers: GatewayWsDisconnectHandler[] = [];
  private ws?: WebSocket;
  private hello?: WsHelloOk;
  private disconnectError?: Error;

  constructor(private readonly options: GatewayWsClientOptions) {}

  /**
   * Binding assigned by the Gateway to this WebSocket connection.
   *
   * A reconnecting application consumer must retain this exact value and
   * present it on its replacement connection. It is intentionally read-only:
   * only the Gateway server can mint the next binding.
   */
  get interactionBinding(): WsHelloOk["interactionBinding"] | undefined {
    return this.hello?.interactionBinding;
  }

  onNotification(handler: GatewayWsNotificationHandler): void {
    this.notificationHandlers.push(handler);
  }

  onDisconnect(handler: GatewayWsDisconnectHandler): void {
    if (this.disconnectError) {
      try {
        handler(this.disconnectError);
      } catch (caughtError) {
        logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.onDisconnect:78", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
        // Disconnect observers must not crash the WebSocket client.
      }
      return;
    }
    this.disconnectHandlers.push(handler);
  }

  async connect(): Promise<WsHelloOk> {
    const ws = new WebSocket(this.options.url);
    this.ws = ws;
    this.disconnectError = undefined;
    await waitForOpen(ws);
    ws.addEventListener("message", (event) => this.handleMessage(String(event.data ?? "")));
    ws.addEventListener("close", () => {
      const error = new Error("Gateway WebSocket closed.");
      if (this.ws === ws) {
        this.ws = undefined;
        this.hello = undefined;
      }
      this.disconnectError = error;
      this.closePending(error);
      for (const handler of this.disconnectHandlers.splice(0)) {
        try {
          handler(error);
        } catch (caughtError) {
          logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.connect:103", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
          // Disconnect observers must not crash the WebSocket client.
        }
      }
    });
    ws.send(
      JSON.stringify({
        type: "hello",
        protocolVersion: this.options.protocolVersion ?? PILOTDECK_GATEWAY_PROTOCOL_VERSION,
        clientName: this.options.clientName ?? "cli",
        clientVersion: this.options.clientVersion ?? "0.1.0",
        token: this.options.token,
      }),
    );

    return new Promise((resolve, reject) => {
      let settled = false;
      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error("Gateway hello timed out."));
        }
      }, 10_000);

      const onClose = (event: CloseEvent) => {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          const reason = event.reason || `code ${event.code}`;
          reject(new Error(`Gateway closed during hello: ${reason}`));
        }
      };
      ws.addEventListener("close", onClose, { once: true });

      const onHello = () => {
        if (settled) return;
        if (this.hello) {
          settled = true;
          clearTimeout(timeout);
          ws.removeEventListener("close", onClose);
          resolve(this.hello);
        } else {
          setTimeout(onHello, 50);
        }
      };
      onHello();
    });
  }

  request(method: WsGatewayMethod, params: unknown): Promise<unknown> {
    const id = randomUUID();
    this.send({ type: "request", id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
  }

  stream(method: WsGatewayMethod, params: unknown): AsyncIterable<GatewayEvent> {
    const id = randomUUID();
    const queue = new AsyncEventQueue<GatewayEvent>();
    this.streams.set(id, queue);
    this.send({ type: "request", id, method, params });
    return queue;
  }

  close(): void {
    this.ws?.close();
  }

  private send(frame: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("Gateway WebSocket is not connected.");
    }
    this.ws.send(JSON.stringify(frame));
  }

  private handleMessage(message: string): void {
    const frame = JSON.parse(message) as WsHelloOk | WsResponseFrame | WsEventFrame | WsNotificationFrame;
    if (frame.type === "hello_ok") {
      this.hello = frame;
      return;
    }
    if (frame.type === "notification") {
      for (const handler of this.notificationHandlers) {
        try {
          handler(frame.name, frame.payload);
        } catch (caughtError) { logCaughtError("gateway/client/GatewayWsClient.GatewayWsClient.handleMessage:189", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* notification handlers must not crash the client */ }
      }
      return;
    }
    if (frame.type === "response") {
      const pending = this.pending.get(frame.id);
      if (!pending) {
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
        const envelope = frame.error as { code?: string; message?: string; validation?: unknown; details?: unknown };
        pending.reject(
          new GatewayRequestError(
            envelope.code ?? "gateway_request_failed",
            envelope.message ?? "Gateway request failed.",
            envelope.validation !== undefined || envelope.details !== undefined
              ? { validation: envelope.validation, details: envelope.details }
              : undefined,
          ),
        );
      }
      return;
    }
    if (frame.type === "event") {
      const stream = this.streams.get(frame.id);
      if (!stream) {
        return;
      }
      if (!frame.final) {
        stream.push(frame.event);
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

class AsyncEventQueue<T> implements AsyncIterable<T> {
  private readonly values: T[] = [];
  private readonly waiters: Array<{
    resolve: (result: IteratorResult<T>) => void;
    reject: (error: Error) => void;
  }> = [];
  private closed = false;
  private error?: Error;

  push(value: T): void {
    const waiter = this.waiters.shift();
    if (waiter) {
      waiter.resolve({ done: false, value });
      return;
    }
    this.values.push(value);
  }

  close(): void {
    this.closed = true;
    for (const waiter of this.waiters.splice(0)) {
      waiter.resolve({ done: true, value: undefined });
    }
  }

  fail(error: Error): void {
    this.error = error;
    this.closed = true;
    for (const waiter of this.waiters.splice(0)) {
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
      return Promise.reject(this.error);
    }
    const value = this.values.shift();
    if (value) {
      return Promise.resolve({ done: false, value });
    }
    if (this.closed) {
      return Promise.resolve({ done: true, value: undefined });
    }
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }
}

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    ws.addEventListener("error", () => reject(new Error("Failed to connect to gateway WebSocket.")), { once: true });
  });
}
