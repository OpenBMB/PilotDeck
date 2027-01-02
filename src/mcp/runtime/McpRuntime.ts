/**
 * `McpRuntime` — top-level orchestrator for many `McpClient`s. Implements
 * M4 (bounded connect concurrency) and exposes the data shape consumed by
 * the `PluginToToolBridge` (`listAllTools`) and the prompt assembler
 * (`getInstructions`).
 *
 * A runtime belongs to a project or a single session.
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

// Readers share one bounded wait. Only the explicit wait tool joins the full discovery.
function createDiscovery(waitMs?: number) {
  let finish!: () => void;
  const done = new Promise<void>(resolve => { finish = resolve; });
  const bounded = waitMs === undefined || !Number.isFinite(waitMs) ? done
    : waitMs <= 0 ? Promise.resolve()
    : new Promise<void>(resolve => {
        const timer = setTimeout(resolve, waitMs);
        void done.then(() => { clearTimeout(timer); resolve(); });
      });
  return { done, bounded, finish };
}

export class McpRuntime {
  private readonly clients = new Map<string, McpClient>();
  private readonly catalogs = new Map<string, PilotDeckMcpToolSpec[]>();
  private readonly discovery = new Map<McpClient, ReturnType<typeof createDiscovery>>();
  private readonly initialRetries = new Map<McpClient, { at: number; delayMs: number }>();
  private readonly queue: Array<() => void> = [];
  private running = 0;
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

  /** Start discovery before the first session needs its tools. */
  warmCatalog(): void {
    if (this.stopped) return;
    for (const client of this.clients.values()) this.schedule(client, true);
  }

  /** Join only the work that was outstanding when the tool list was published. */
  pendingDiscovery(): Promise<unknown> | undefined {
    if (this.discovery.size) return Promise.all([...this.discovery.values()].map(job => job.done));
  }

  currentCatalog(): PilotDeckMcpToolSpec[] {
    if (this.stopped) throw new Error("MCP runtime is stopped");
    return structuredClone(this.servers.flatMap(server => this.catalogs.get(server.id) ?? []));
  }

  // Track discovery per server. A slow integration must not prevent another
  // server from publishing a changed schema on the next request.
  private schedule(client: McpClient, initial: boolean): void {
    if (this.discovery.has(client)) return;
    const retry = this.initialRetries.get(client);
    if (retry && !this.catalogs.has(client.spec.id) && client.getStatus() === "error" && Date.now() < retry.at) return;
    // Cache hits must not queue behind servers still starting up.
    const cached = client.cachedTools();
    if (cached) {
      this.catalogs.set(client.spec.id, cached);
      return;
    }
    const version = this.stopVersion;
    const job = createDiscovery(this.options.catalogWaitMs);
    this.discovery.set(client, job);
    const run = async () => {
      this.running++;
      try {
        if (initial) {
          await client.start();
          if (version !== this.stopVersion) return;
        }
        const tools = await client.listTools();
        if (version !== this.stopVersion) return;
        this.initialRetries.delete(client);
        this.catalogs.set(client.spec.id, tools);
      } catch (err) {
        if (version !== this.stopVersion) return;
        // Only a failed connection without a first catalog needs a new way in.
        // Let the next reader retry discovery; never start a background timer.
        if (client.getStatus() === "error" && !this.catalogs.has(client.spec.id)) {
          const delayMs = retry ? Math.min(retry.delayMs * 2, 60_000) : 5_000;
          this.initialRetries.set(client, { at: Date.now() + delayMs, delayMs });
        }
        if (initial) {
          console.warn(`[pilotdeck] MCP discovery failed (server=${client.spec.id}): ${err instanceof Error ? err.message : String(err)}`);
        }
        // A failed refresh leaves the previous complete contract available.
      } finally {
        if (version === this.stopVersion) {
          this.discovery.delete(client);
          job.finish();
          this.running--;
          this.queue.shift()?.();
        }
      }
    };
    if (this.running < Math.max(1, this.options.connectConcurrency)) void run();
    else this.queue.push(run);
  }

  /** Start each client. Errors are captured per server (do not abort the rest). */
  async start(): Promise<PilotDeckMcpClientStatusEntry[]> {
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
              results.push({ serverId: client.spec.id, status: client.getStatus() });
            } catch (err) {
              const error = err instanceof Error ? err.message : String(err);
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
    this.queue.length = 0;
    this.running = 0;
    for (const job of this.discovery.values()) job.finish();
    this.discovery.clear();
    this.initialRetries.clear();
    this.catalogs.clear();
    const pending = Promise.all([...this.clients.values()].map(c => c.close())).then(() => {});
    this.stopInFlight = pending;
    try { await pending; }
    finally { if (this.stopInFlight === pending) this.stopInFlight = undefined; }
  }

  async refreshToolCatalog(signal?: AbortSignal): Promise<PilotDeckMcpToolSpec[]> {
    await this.waitForCatalog(signal);
    return this.currentCatalog();
  }

  /** Concurrent readers share each server's deadline, including time in the queue. */
  async waitForCatalog(signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    if (this.stopped) throw new Error("MCP runtime is stopped");
    for (const client of this.clients.values()) {
      const status = client.getStatus();
      const retry = status === "error" && this.initialRetries.has(client);
      if (status === "ready" || this.catalogs.has(client.spec.id) || retry) {
        this.schedule(client, false);
      }
    }
    await awaitWithAbort(signal, () => Promise.all([...this.discovery.values()].map(job => job.bounded)));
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
