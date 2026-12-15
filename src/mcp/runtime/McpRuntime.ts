/**
 * `McpRuntime` — top-level orchestrator for many `McpClient`s. Implements
 * M4 (bounded connect concurrency) and exposes the data shape consumed by
 * the `PluginToToolBridge` (`listAllTools`) and the prompt assembler
 * (`getInstructions`).
 *
 * The runtime is process-local (one per agent session). Cross-process
 * sharing is not in scope for this PR.
 */

import { McpClient, type McpClientOptions } from "../client/McpClient.js";
import { awaitWithAbort } from "../../runtime/abort.js";
import type {
  PilotDeckMcpClientStatusEntry,
  PilotDeckMcpServerInstructions,
  PilotDeckMcpServerSpec,
  PilotDeckMcpToolSpec,
} from "../protocol/types.js";

export type McpRuntimeOptions = {
  /** Max parallel `connect()` calls during `start()`. M4. Default 5. */
  connectConcurrency?: number;
  /** Gateway readers may continue with the last complete per-server contracts. */
  catalogWaitMs?: number;
  /** Per-client options passed through to `McpClient`. */
  clientOptions?: McpClientOptions;
};

export class McpRuntime {
  private readonly clients = new Map<string, McpClient>();
  private readonly catalogs = new Map<string, PilotDeckMcpToolSpec[]>();
  private refreshInFlight?: Promise<PilotDeckMcpToolSpec[]>;
  private refreshDeadline = 0;
  private stopVersion = 0;
  private stopped = false;
  private stopInFlight?: Promise<void>;
  private readonly options: Required<Pick<McpRuntimeOptions, "connectConcurrency">> &
    Pick<McpRuntimeOptions, "clientOptions" | "catalogWaitMs">;

  constructor(
    public readonly servers: PilotDeckMcpServerSpec[],
    options: McpRuntimeOptions = {},
  ) {
    this.options = {
      connectConcurrency: options.connectConcurrency ?? 5,
      clientOptions: options.clientOptions,
      catalogWaitMs: options.catalogWaitMs,
    };
    for (const spec of servers) {
      this.clients.set(spec.id, new McpClient(spec, this.options.clientOptions));
    }
  }

  /** Begin bounded parallel discovery without making every session await the slowest server. */
  warmCatalog(): void {
    if (this.stopped || this.refreshInFlight) return;
    const pending = this.start(true).then(() => this.currentCatalog());
    this.trackRefresh(pending);
  }

  /** A model that needs missing tools can join discovery in the same turn. */
  pendingDiscovery(): Promise<unknown> | undefined {
    return performance.now() >= this.refreshDeadline ? this.refreshInFlight : undefined;
  }

  private currentCatalog(): PilotDeckMcpToolSpec[] {
    return this.servers.flatMap(server => this.catalogs.get(server.id) ?? []);
  }

  private trackRefresh(pending: Promise<PilotDeckMcpToolSpec[]>): void {
    this.refreshDeadline = performance.now() + (this.options.catalogWaitMs ?? Infinity);
    this.refreshInFlight = pending;
    void pending.finally(() => {
      if (this.refreshInFlight === pending) this.refreshInFlight = undefined;
    }).catch(() => {});
  }

  /** Start each client. Errors are captured per server (do not abort the rest). */
  async start(discover = false): Promise<PilotDeckMcpClientStatusEntry[]> {
    this.stopped = false;
    const stopVersion = this.stopVersion;
    const queue = [...this.clients.values()];
    const concurrency = Math.max(1, Math.min(this.options.connectConcurrency, queue.length));
    const results: PilotDeckMcpClientStatusEntry[] = [];

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(
        (async () => {
          while (queue.length > 0) {
            if (stopVersion !== this.stopVersion) break;
            const client = queue.shift();
            if (!client) break;
            try {
              await client.start();
              if (discover && stopVersion === this.stopVersion) {
                const tools = await client.listTools();
                if (stopVersion === this.stopVersion) this.catalogs.set(client.spec.id, tools);
              }
              results.push({ serverId: client.spec.id, status: client.getStatus() });
            } catch (err) {
              const error = err instanceof Error ? err.message : String(err);
              if (discover && stopVersion === this.stopVersion) {
                console.warn(`[pilotdeck] MCP discovery failed (server=${client.spec.id}): ${error}`);
              }
              results.push({ serverId: client.spec.id, status: "error", error });
            }
          }
        })(),
      );
    }
    await Promise.all(workers);
    return results;
  }

  getClient(serverId: string): McpClient | undefined {
    return this.clients.get(serverId);
  }

  async stop(): Promise<void> {
    if (this.stopped) return this.stopInFlight;
    this.stopped = true;
    this.stopVersion++;
    this.refreshInFlight = undefined;
    this.catalogs.clear();
    const pending = Promise.all([...this.clients.values()].map(c => c.close())).then(() => {});
    this.stopInFlight = pending;
    try { await pending; }
    finally { if (this.stopInFlight === pending) this.stopInFlight = undefined; }
  }

  /** Refresh ready or previously discovered servers, retaining failed servers' last complete catalog. */
  async refreshToolCatalog(signal?: AbortSignal): Promise<PilotDeckMcpToolSpec[]> {
    signal?.throwIfAborted();
    if (this.stopped) throw new Error("MCP runtime is stopped");
    if (!this.refreshInFlight) this.trackRefresh(this.refreshCatalog());
    const pending = this.refreshInFlight!;
    const waitMs = this.refreshDeadline - performance.now();
    if (waitMs <= 0) return structuredClone(this.currentCatalog());
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const tools = await awaitWithAbort(signal, () => !Number.isFinite(waitMs) ? pending : Promise.race([
        pending,
        new Promise<PilotDeckMcpToolSpec[]>(resolve => {
          timer = setTimeout(() => {
            if (this.refreshInFlight === pending) this.refreshDeadline = 0;
            resolve(this.currentCatalog());
          }, waitMs);
        }),
      ]));
      if (this.stopped) throw new Error("MCP runtime stopped during catalog refresh");
      return structuredClone(tools);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private async refreshCatalog(): Promise<PilotDeckMcpToolSpec[]> {
    const stopVersion = this.stopVersion;

    const queue = [...this.clients.values()].filter(client => client.getStatus() === "ready" || this.catalogs.has(client.spec.id));
    await Promise.all(Array.from({ length: Math.max(1, Math.min(this.options.connectConcurrency, queue.length)) }, async () => {
      while (queue.length) {
        if (stopVersion !== this.stopVersion) return;
        const client = queue.shift()!;
        try {
          const tools = await client.listTools();
          if (stopVersion === this.stopVersion) this.catalogs.set(client.spec.id, tools);
        }
        catch { /* Keep the last complete contract until this server recovers. */ }
      }
    }));
    if (stopVersion !== this.stopVersion) throw new Error("MCP runtime stopped during catalog refresh");
    return this.currentCatalog();
  }

  /** Aggregate every advertised tool across every client. */
  async listAllTools(): Promise<PilotDeckMcpToolSpec[]> {
    const out: PilotDeckMcpToolSpec[] = [];
    for (const client of this.clients.values()) {
      if (client.getStatus() !== "ready") continue;
      try {
        const tools = await client.listTools();
        this.catalogs.set(client.spec.id, tools);
        out.push(...tools);
      } catch {
        // skip — `start()` already recorded the error
      }
    }
    return out;
  }

  /** Runtime-fetched server instructions (B3 upgrade path). */
  getInstructions(): PilotDeckMcpServerInstructions[] {
    const out: PilotDeckMcpServerInstructions[] = [];
    for (const client of this.clients.values()) {
      if (client.getStatus() !== "ready") continue;
      if (this.options.catalogWaitMs !== undefined && !this.catalogs.has(client.spec.id)) continue;
      const instructions = client.getInstructions();
      if (instructions.trim().length === 0) continue;
      out.push({ serverId: client.spec.id, instructions });
    }
    out.sort((a, b) => a.serverId.localeCompare(b.serverId));
    return out;
  }

  statuses(): PilotDeckMcpClientStatusEntry[] {
    return [...this.clients.values()].map((c) => ({
      serverId: c.spec.id,
      status: c.getStatus(),
    }));
  }
}
