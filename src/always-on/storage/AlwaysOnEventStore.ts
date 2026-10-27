import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import type { AlwaysOnPhaseEvent } from "../protocol/types.js";
import type { AlwaysOnPaths } from "./AlwaysOnPaths.js";
import { readJsonlSource } from "./JsonlSource.js";
import { withStoreWriteLock } from "../../storage/StoreWriteLock.js";

export class AlwaysOnEventStore {
  constructor(private readonly paths: AlwaysOnPaths) {}

  async appendEvent(event: AlwaysOnPhaseEvent): Promise<void> {
    await withStoreWriteLock(this.paths.projectDir, async () => {
      await readJsonlSource(this.paths.eventsFile, isPhaseEvent);
      await mkdir(dirname(this.paths.eventsFile), { recursive: true });
      await appendFile(this.paths.eventsFile, JSON.stringify(event) + "\n", "utf-8");
    });
  }

  async readEvents(opts?: { since?: string; limit?: number }): Promise<AlwaysOnPhaseEvent[]> {
    let events = await readJsonlSource(this.paths.eventsFile, isPhaseEvent) as AlwaysOnPhaseEvent[];

    if (opts?.since) {
      const sinceMs = Date.parse(opts.since);
      if (Number.isFinite(sinceMs)) {
        events = events.filter((e) => Date.parse(e.timestamp) >= sinceMs);
      }
    }

    events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    if (opts?.limit && opts.limit > 0) {
      events = events.slice(0, opts.limit);
    }

    return events;
  }
}

function isPhaseEvent(value: unknown): value is AlwaysOnPhaseEvent {
  if (!value || typeof value !== "object") return false;
  const event = value as Record<string, unknown>;
  return event.schemaVersion === 1
    && ["eventId", "runId", "projectKey", "timestamp"].every(key => typeof event[key] === "string" && event[key].length > 0)
    && Number.isFinite(Date.parse(event.timestamp as string))
    && ["discovery_started", "plan_produced", "no_plan", "workspace_started", "workspace_ready", "execution_started", "execution_completed",
      "report_started", "report_produced", "apply_started", "apply_completed", "run_completed", "run_failed"].includes(event.phase as string);
}
