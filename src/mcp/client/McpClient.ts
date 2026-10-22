import { logCatch } from "../../tool/catchLogging.js";
/**
 * `McpClient` — single-server façade around `@modelcontextprotocol/sdk`'s
 * `Client`. Implements behaviours M1, M2, M3, M5, M6, M14, M15, M16 from
 * the §6.1 contract.
 *
 * - M1 connect() is memoized internally (calling `start` twice yields the
 *   same connection).
 * - M2 transports: `stdio`, `streamable_http`, and legacy `sse`.
 * - M3 wraps `callTool` / `listTools` with a configurable timeout
 *   (default 60s; cf. legacy 27.8h — see `intentional_difference`).
 * - M5 / M15 detects `mcp_session_expired` and triggers exactly one
 *   reconnect attempt for the next call.
 * - M5b on `-32001 Request timed out` we recycle the underlying transport
 *   (close + drop refs) before re-throwing, so the *next* `callTool` /
 *   `listTools` spawns a fresh subprocess. Stdio MCP servers like
 *   `@playwright/mcp` can keep an in-flight request pending server-side
 *   after a client timeout (e.g. `page.goto` stuck on a dead TCP
 *   connection), which wedges every follow-up call from the same session.
 * - M6 LRU-caches the result of `listTools()` for `LRU_TTL_MS` (5 min).
 *   Cache is invalidated on reconnect.
 *
 * Errors raised by `callTool` / `listTools` always carry one of the
 * PilotDeck-style `mcp_*` error codes via the `code` field on the thrown
 * error, so the caller can map them back to `PilotDeckToolErrorCode`.
 */

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recursivelySanitizeUnicode } from "../runtime/sanitize.js";
import { truncateMcpToolDescription } from "../runtime/truncate.js";
import { buildMcpToolWireName } from "../runtime/wireName.js";
import { networkFetch } from "../../network/fetch.js";
import type {
  PilotDeckMcpServerSpec,
  PilotDeckMcpStatus,
  PilotDeckMcpToolSpec,
} from "../protocol/types.js";

const DEFAULT_CALL_TIMEOUT_MS = parseInt(
  process.env.PILOTDECK_MCP_TOOL_TIMEOUT_MS ?? "60000",
  10,
);
const LIST_TOOLS_CACHE_TTL_MS = 5 * 60 * 1000;

export type McpClientOptions = {
  callTimeoutMs?: number;
  /** Connect handshake timeout. Default 10s. */
  handshakeTimeoutMs?: number;
  /** Optional override for testing — supply a pre-built Transport instance. */
  transportFactory?: (spec: PilotDeckMcpServerSpec) => Transport;
  /** Optional fetch override for testing HTTP and legacy SSE transports. */
  fetch?: typeof fetch;
};

export class McpClientError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "mcp_handshake_failed"
      | "mcp_call_timeout"
      | "mcp_session_expired"
      | "mcp_call_failed"
      | "mcp_unsupported_transport",
    public readonly serverId?: string,
    public readonly outcome?: "result_unknown",
  ) {
    super(message);
    this.name = "McpClientError";
  }
}

type ListToolsCache = {
  expiresAt: number;
  tools: PilotDeckMcpToolSpec[];
};

export class McpClient {
  private client: Client | null = null;
  private transport: Transport | null = null;
  private status: PilotDeckMcpStatus = "idle";
  private listToolsCache: ListToolsCache | null = null;
  private serverInstructions = "";
  private connectPromise: Promise<void> | null = null;
  private reconnectInFlight = false;
  private perSessionDir: string | null = null;
  private closePromise?: Promise<void>;
  private closing = false;
  private readonly retiredCleanup = new Set<Promise<void>>();
  private readonly cleanupFailures: unknown[] = [];

  constructor(
    public readonly spec: PilotDeckMcpServerSpec,
    private readonly options: McpClientOptions = {},
  ) {}

  getStatus(): PilotDeckMcpStatus {
    return this.status;
  }

  getInstructions(): string {
    return this.serverInstructions;
  }

  /** M1 — memoized connect. */
  async start(): Promise<void> {
    if (this.closing) throw new McpClientError("MCP client is closing", "mcp_handshake_failed", this.spec.id);
    if (this.connectPromise) return this.connectPromise;
    this.connectPromise = this.runConnect();
    try {
      await this.connectPromise;
    } catch (err) { logCatch("warn", "mcp.client.McpClient.start.catch111", err, { serverId: this.spec.id });
      this.connectPromise = null;
      throw err;
    }
  }

  private async runConnect(): Promise<void> {
    this.status = "connecting";
    const transport = this.buildTransport();
    const client = new Client(
      { name: "pilotdeck", version: "0.1.0" },
      { capabilities: { elicitation: {} } },
    );
    const handshakeMs = this.options.handshakeTimeoutMs ?? 10_000;
    try {
      await withTimeout(
        client.connect(transport),
        handshakeMs,
        () =>
          new McpClientError(
            `MCP handshake timed out after ${handshakeMs}ms (server=${this.spec.id})`,
            "mcp_handshake_failed",
            this.spec.id,
          ),
      );
    } catch (err) { logCatch("warn", "mcp.client.McpClient.runConnect.catch136", err, { serverId: this.spec.id });
      this.status = "error";
      const failure = err instanceof McpClientError
        ? err
        : new McpClientError(
            `MCP handshake failed: ${err instanceof Error ? err.message : String(err)}`,
            "mcp_handshake_failed",
            this.spec.id,
          );
      try { await client.close(); }
      catch (cleanupError) {
        logCatch("warn", "mcp.client.handshake_cleanup_failed", cleanupError, { serverId: this.spec.id });
        this.cleanupFailures.push(cleanupError);
        throw new AggregateError([failure, cleanupError], "MCP handshake and cleanup failed.");
      }
      throw failure;
    }
    this.client = client;
    this.transport = transport;
    this.status = "ready";
    const instructions = (client.getServerCapabilities() as { instructions?: string } | undefined)
      ?.instructions;
    this.serverInstructions =
      typeof instructions === "string"
        ? instructions
        : (this.peekInstructions(client) ?? "");
  }

  private peekInstructions(client: Client): string | undefined {
    const raw = (client as unknown as { _serverInstructions?: string })
      ._serverInstructions;
    return typeof raw === "string" ? raw : undefined;
  }

  private buildTransport(): Transport {
    if (this.options.transportFactory) {
      return this.options.transportFactory(this.spec);
    }
    if (this.spec.transport === "stdio") {
      let args = this.spec.args;
      if (this.spec.perSession && !this.spec.env?.PILOTDECK_SESSION_STORAGE_ROOT) {
        const baseDir = this.spec.env?.PILOTDECK_SESSION_TMPDIR ?? tmpdir();
        mkdirSync(baseDir, { recursive: true });
        const dir = mkdtempSync(join(baseDir, `pilotdeck-mcp-${this.spec.id}-`));
        this.perSessionDir = dir;
        args = [...(args ?? []), `--user-data-dir=${dir}`];
      }
      return new StdioClientTransport({
        command: this.spec.command,
        args,
        env: this.spec.env,
        cwd: this.spec.cwd,
      });
    }
    if (this.spec.transport === "streamable_http") {
      const url = new URL(this.spec.url);
      return new StreamableHTTPClientTransport(url, {
        requestInit: { headers: this.spec.headers ?? {} },
        fetch: (input, init) => {
          const method = String(init?.method ?? "GET").toUpperCase();
          const fetchImpl = this.options.fetch;
          return (fetchImpl ?? networkFetch)(input as RequestInfo, init, {
            timeoutMs: method === "POST"
              ? this.options.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS
              : this.options.handshakeTimeoutMs ?? 10_000,
            retry: {
              maxRetries: 1,
              baseDelayMs: 500,
              maxDelayMs: 5_000,
            },
          });
        },
      });
    }
    if (this.spec.transport === "sse") {
      const fetchImpl = this.options.fetch ?? fetch;
      return new SSEClientTransport(new URL(this.spec.url), {
        // SSE uses the same headers for its event stream and JSON-RPC POST endpoint.
        requestInit: { headers: this.spec.headers ?? {} },
        eventSourceInit: { fetch: fetchImpl },
        fetch: fetchImpl,
      });
    }
    const fallback = this.spec as PilotDeckMcpServerSpec;
    throw new McpClientError(
      `Unsupported transport: ${(fallback as { transport: string }).transport}`,
      "mcp_unsupported_transport",
      fallback.id,
    );
  }

  /** M6 — LRU-cached tools/list. */
  async listTools(options: { signal?: AbortSignal } = {}): Promise<PilotDeckMcpToolSpec[]> {
    options.signal?.throwIfAborted();
    const cached = this.listToolsCache;
    if (cached && cached.expiresAt > Date.now()) return cached.tools;

    await this.start();
    options.signal?.throwIfAborted();
    if (!this.client) {
      throw new McpClientError("Client not connected", "mcp_handshake_failed", this.spec.id);
    }
    let sdkResult;
    try {
      sdkResult = await this.callWithReconnect(() => {
        options.signal?.throwIfAborted();
        return this.client!.listTools(undefined, {
          timeout: this.options.callTimeoutMs ?? this.spec.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS,
          ...(options.signal === undefined ? {} : { signal: options.signal }),
        });
      }, options.signal);
    } catch (error) {
      logCatch(options.signal?.aborted ? "debug" : "warn", "mcp.client.listTools.failed",
        options.signal?.aborted ? options.signal.reason : error, { serverId: this.spec.id });
      options.signal?.throwIfAborted();
      throw error;
    }
    options.signal?.throwIfAborted();

    const tools = (sdkResult.tools ?? []).map((tool: unknown) => this.toToolSpec(tool));
    this.listToolsCache = {
      tools,
      expiresAt: Date.now() + LIST_TOOLS_CACHE_TTL_MS,
    };
    return tools;
  }

  /** Tool dispatch is never replayed: a failed response cannot disprove an effect. */
  async callTool(
    toolName: string,
    args: unknown,
    options: { signal?: AbortSignal; timeoutMs?: number } = {},
  ): Promise<{ content: unknown; isError?: boolean }> {
    options.signal?.throwIfAborted();
    await this.start();
    options.signal?.throwIfAborted();
    if (!this.client) {
      throw new McpClientError("Client not connected", "mcp_handshake_failed", this.spec.id);
    }
    const timeoutMs = options.timeoutMs ?? this.options.callTimeoutMs ?? this.spec.callTimeoutMs ?? DEFAULT_CALL_TIMEOUT_MS;
    let result;
    try {
      result = await this.client.callTool(
        { name: toolName, arguments: (args ?? {}) as Record<string, unknown> },
        undefined,
        {
          timeout: timeoutMs,
          signal: options.signal,
        },
      );
    } catch (error) {
      logCatch(options.signal?.aborted ? "debug" : "warn", "mcp.client.tool_outcome_unknown", error, { serverId: this.spec.id });
      const cause = (error ?? {}) as { code?: number; message?: string };
      const expired = this.isSessionExpired(error);
      const timedOut = cause.code === -32001 || /timed out|timeout/i.test(cause.message ?? "");
      if (expired || timedOut) this.recycleTransportAfterTimeout();
      throw new McpClientError(
        `MCP tool outcome is unknown (server=${this.spec.id}): ${cause.message ?? String(error)}`,
        expired ? "mcp_session_expired" : timedOut ? "mcp_call_timeout" : "mcp_call_failed",
        this.spec.id,
        "result_unknown",
      );
    }
    return {
      content: recursivelySanitizeUnicode(result.content),
      isError: typeof result.isError === "boolean" ? result.isError : undefined,
    };
  }

  /** M5 + M15 wrapper. Triggers exactly one reconnect on session-expired errors. */
  private async callWithReconnect<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    try {
      return await fn();
    } catch (err) { logCatch(signal?.aborted ? "debug" : "warn", "mcp.client.McpClient.callWithReconnect.catch274", err, { serverId: this.spec.id });
      signal?.throwIfAborted();
      if (this.isSessionExpired(err) && !this.reconnectInFlight) {
        this.reconnectInFlight = true;
        try {
          await this.reconnect();
          return await fn();
        } finally {
          this.reconnectInFlight = false;
        }
      }
      if (err instanceof McpClientError) throw err;
      const e = err as Error & { code?: number };
      if (e.code === -32001 || /timed out|timeout/i.test(e.message ?? "")) {
        this.recycleTransportAfterTimeout();
        throw new McpClientError(
          `MCP call timed out (server=${this.spec.id}): ${e.message}`,
          "mcp_call_timeout",
          this.spec.id,
        );
      }
      throw new McpClientError(
        `MCP call failed (server=${this.spec.id}): ${e.message ?? "unknown"}`,
        "mcp_call_failed",
        this.spec.id,
      );
    }
  }

  private isSessionExpired(err: unknown): boolean {
    const e = err as { code?: number; message?: string; statusCode?: number } | null;
    if (!e) return false;
    if (e.statusCode === 404) return true;
    return /session.*expired/i.test(e.message ?? "");
  }

  /**
   * M5b — drop the wedged transport so the next call spawns a fresh
   * subprocess.
   *
   * `-32001` only cancels the client's wait; the server-side request often
   * keeps running. For long-running stdio MCPs (notably `@playwright/mcp`
   * blocked inside `page.goto` on a dead TCP connection) the subprocess
   * stays stuck and every subsequent call from the same session also
   * times out. We null out local refs synchronously — so any caller racing
   * into `start()` opens a brand-new connection — and close + clean up
   * the old transport asynchronously in the background.
   */
  private recycleTransportAfterTimeout(): void {
    const oldClient = this.client;
    const oldDir = this.perSessionDir;
    this.client = null;
    this.transport = null;
    this.connectPromise = null;
    this.listToolsCache = null;
    this.perSessionDir = null;
    this.status = "error";
    const cleanup = (async () => {
      const errors: unknown[] = [];
      try {
        await oldClient?.close();
      } catch (caughtError) { logCatch("warn", "mcp.client.McpClient.recycleTransportAfterTimeout.catch333", caughtError, { serverId: this.spec.id });
        errors.push(caughtError);
      }
      if (oldDir) {
        try {
          rmSync(oldDir, { recursive: true, force: true });
        } catch (caughtError) { logCatch("warn", "mcp.client.McpClient.recycleTransportAfterTimeout.catch339", caughtError, { serverId: this.spec.id });
          errors.push(caughtError);
        }
      }
      if (errors.length) throw new AggregateError(errors, "Failed to recycle MCP transport.");
    })();
    this.retiredCleanup.add(cleanup);
    void cleanup.then(() => this.retiredCleanup.delete(cleanup), error => {
      this.retiredCleanup.delete(cleanup);
      this.cleanupFailures.push(error);
    });
  }

  /** M5 — close the existing client and reconnect. */
  private async reconnect(): Promise<void> {
    this.status = "connecting";
    this.listToolsCache = null;
    try {
      await this.client?.close();
    } catch (caughtError) { logCatch("warn", "mcp.client.McpClient.reconnect.catch352", caughtError, { serverId: this.spec.id });
      this.cleanupFailures.push(caughtError);
      throw caughtError;
    }
    this.client = null;
    this.transport = null;
    this.connectPromise = null;
    await this.start();
  }

  close(): Promise<void> {
    this.closing = true;
    return this.closePromise ??= this.closeOwnedResources();
  }

  private async closeOwnedResources(): Promise<void> {
    await this.connectPromise?.catch(error => {
      logCatch("warn", "mcp.client.close.connect_failed", error, { serverId: this.spec.id });
    });
    const errors: unknown[] = [];
    try {
      await this.client?.close();
    } catch (caughtError) { logCatch("warn", "mcp.client.McpClient.close.catch364", caughtError, { serverId: this.spec.id });
      errors.push(caughtError);
    }
    this.client = null;
    this.transport = null;
    this.connectPromise = null;
    this.status = "idle";
    this.listToolsCache = null;
    if (this.perSessionDir) {
      try {
        rmSync(this.perSessionDir, { recursive: true, force: true });
      } catch (caughtError) { logCatch("warn", "mcp.client.McpClient.close.catch375", caughtError, { serverId: this.spec.id }); errors.push(caughtError); }
      this.perSessionDir = null;
    }
    await Promise.allSettled([...this.retiredCleanup]);
    errors.push(...this.cleanupFailures);
    if (errors.length) throw new AggregateError(errors, "Failed to close MCP client resources.");
  }

  private toToolSpec(raw: unknown): PilotDeckMcpToolSpec {
    const sanitized = recursivelySanitizeUnicode(raw) as {
      name: string;
      description?: string;
      inputSchema?: unknown;
      annotations?: PilotDeckMcpToolSpec["annotations"];
      _meta?: Record<string, unknown>;
    };
    const wireName = buildMcpToolWireName(this.spec.id, sanitized.name);
    return {
      serverId: this.spec.id,
      toolName: sanitized.name,
      wireName,
      description: truncateMcpToolDescription(sanitized.description ?? ""),
      inputSchema: sanitized.inputSchema ?? { type: "object", properties: {} },
      annotations: sanitized.annotations,
      meta: sanitized._meta,
    };
  }
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  errorFactory: () => Error,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(errorFactory()), timeoutMs);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        logCatch("warn", "mcp.client.withTimeout.rejection", e);
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
