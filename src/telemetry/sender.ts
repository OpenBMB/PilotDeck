import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type {
  AnalyticsEvent,
  AnalyticsEventEnvelope,
  TelemetryConfig,
  TelemetrySenderMetrics,
} from "./types.js";
import { logCatch } from "./catchLog.js";

type TelemetrySenderDeps = {
  fetchImpl?: typeof fetch;
};

export class TelemetrySender {
  private readonly fetchImpl: typeof fetch;
  private readonly queue: AnalyticsEventEnvelope[] = [];
  private readonly metrics: TelemetrySenderMetrics = {
    queued: 0,
    sent: 0,
    sendFailures: 0,
    retries: 0,
    dropped: 0,
    queueDepth: 0,
  };

  private timer: NodeJS.Timeout | undefined;
  private flushPromise?: Promise<void>;
  private shutdownPromise?: Promise<void>;
  private closed = false;

  constructor(
    private config: TelemetryConfig,
    deps: TelemetrySenderDeps = {},
  ) {
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.restoreQueue();
    if (this.config.enabled) {
      this.timer = setInterval(() => {
        void this.flush();
      }, this.config.flushIntervalMs);
      this.timer.unref();
    }
  }

  setEnabled(enabled: boolean): void {
    if (this.closed) return;
    if (this.config.enabled === enabled) return;
    this.config = { ...this.config, enabled };
    if (enabled) {
      if (!this.timer) {
        this.timer = setInterval(() => {
          void this.flush();
        }, this.config.flushIntervalMs);
        this.timer.unref();
      }
    } else {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = undefined;
      }
      void this.flush();
    }
  }

  enqueue(event: AnalyticsEvent): void {
    if (this.closed || !this.config.enabled) {
      return;
    }
    if (this.queue.length >= this.config.maxQueueSize) {
      this.metrics.dropped += 1;
      this.syncQueueDepth();
      return;
    }
    this.queue.push({ event, attempts: 0 });
    this.metrics.queued += 1;
    this.syncQueueDepth();
    if (this.queue.length >= this.config.batchSize) {
      void this.flush();
    }
  }

  flush(): Promise<void> {
    if (this.flushPromise) return this.flushPromise;
    if (this.closed) return this.shutdownPromise ?? Promise.resolve();
    if (!this.config.enabled || this.queue.length === 0) return Promise.resolve();
    this.flushPromise = this.flushQueue().finally(() => { this.flushPromise = undefined; });
    return this.flushPromise;
  }

  private async flushQueue(): Promise<void> {
      while (this.queue.length > 0) {
        const batch = this.queue.splice(0, this.config.batchSize);
        try {
          await this.sendBatch(batch.map((item) => item.event));
          this.metrics.sent += batch.length;
          this.metrics.lastSuccessAt = new Date().toISOString();
        } catch (error) {
          logCatch("warn", "telemetry.flush.send_batch", error);
          this.metrics.sendFailures += 1;
          for (const item of batch.reverse()) {
            if (item.attempts + 1 > this.config.maxRetries) {
              this.metrics.dropped += 1;
              continue;
            }
            this.metrics.retries += 1;
            this.queue.unshift({ ...item, attempts: item.attempts + 1 });
          }
          break;
        } finally {
          this.syncQueueDepth();
        }
      }
  }

  shutdown(): Promise<void> {
    if (this.shutdownPromise) return this.shutdownPromise;
    const flushing = this.flush();
    this.closed = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
    this.shutdownPromise = flushing.then(() => {
      // Keep admission closed; only a failed disk operation may be retried.
      if (!this.persistQueue()) this.shutdownPromise = undefined;
    });
    return this.shutdownPromise;
  }

  snapshot(): TelemetrySenderMetrics {
    this.syncQueueDepth();
    return { ...this.metrics };
  }

  private async sendBatch(batch: AnalyticsEvent[]): Promise<void> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort("telemetry_timeout"), this.config.timeoutMs);
    try {
      const response = await this.fetchImpl(`${trimTrailingSlash(this.config.baseUrl)}/collect`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(batch),
        signal: controller.signal,
      });
      try {
        if (!response.ok) {
          throw new Error(`Telemetry upload failed (${response.status}).`);
        }
      } finally {
        try {
          await response.body?.cancel();
        } catch (error) {
          logCatch("warn", "telemetry.send_batch.response_release", error);
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  }

  private restoreQueue(): void {
    try {
      const raw = readFileSync(this.config.queueFilePath, "utf8");
      const lines = raw.split("\n").map((line) => line.trim()).filter(Boolean);
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line) as AnalyticsEventEnvelope;
          if (parsed?.event?.eventId) {
            this.queue.push({
              event: parsed.event,
              attempts: Math.max(0, Number(parsed.attempts) || 0),
            });
          }
        } catch (error) {
          logCatch("debug", "telemetry.queue.restore_line", error);
          // Ignore malformed lines.
        }
      }
      this.syncQueueDepth();
      // Keep the queue file on disk; it will be overwritten on clean shutdown.
    } catch (error) {
      logCatch("debug", "telemetry.queue.restore", error);
      // noop: file might not exist or malformed lines were ignored.
    }
  }

  private persistQueue(): boolean {
    let temporaryPath: string | undefined;
    try {
      if (this.queue.length === 0) {
        rmSync(this.config.queueFilePath, { force: true });
        return true;
      }
      mkdirSync(dirname(this.config.queueFilePath), { recursive: true });
      const lines = this.queue.map((item) => JSON.stringify(item));
      temporaryPath = `${this.config.queueFilePath}.${randomUUID()}.tmp`;
      writeFileSync(
        temporaryPath,
        `${lines.join("\n")}\n`,
        { encoding: "utf8", flag: "wx" },
      );
      renameSync(temporaryPath, this.config.queueFilePath);
      temporaryPath = undefined;
      return true;
    } catch (error) {
      logCatch("warn", "telemetry.queue.persist", error);
      return false;
    } finally {
      if (temporaryPath) {
        try {
          rmSync(temporaryPath, { force: true });
        } catch (error) {
          logCatch("warn", "telemetry.queue.persist_cleanup", error);
        }
      }
    }
  }

  private syncQueueDepth(): void {
    this.metrics.queueDepth = this.queue.length;
  }
}

function trimTrailingSlash(input: string): string {
  return input.endsWith("/") ? input.slice(0, -1) : input;
}
