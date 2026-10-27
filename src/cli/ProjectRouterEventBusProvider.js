import { logCaughtError } from "../composition/catchLogging.js";
import { appendFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { join, resolve } from "node:path";
/**
 * Native application provider for Router's append-only event observation.
 *
 * The Router remains the producer of decisions and retries. This provider
 * only records those already-canonical events and forwards retry progress to
 * an optional live observer; neither output becomes Session durable state.
 */
export class ProjectRouterEventBusProvider {
    options;
    constructor(options) {
        this.options = options;
    }
    create() {
        const eventsPath = this.ensureEventsPath();
        return {
            emit: (event) => this.emit(eventsPath, event),
        };
    }
    ensureEventsPath() {
        const routerDir = resolve(this.options.pilotHome, "router");
        const eventsPath = join(routerDir, "events.jsonl");
        try {
            mkdirSync(routerDir, { recursive: true });
        }
        catch (caughtError) {
            logCaughtError("cli/ProjectRouterEventBusProvider.ProjectRouterEventBusProvider.ensureEventsPath:35", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best-effort directory creation */
        }
        try {
            const oldPath = resolve(this.options.pilotHome, "router-events.jsonl");
            if (!existsSync(eventsPath) && existsSync(oldPath))
                renameSync(oldPath, eventsPath);
        }
        catch (caughtError) {
            logCaughtError("cli/ProjectRouterEventBusProvider.ProjectRouterEventBusProvider.ensureEventsPath:39", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); /* best-effort legacy event-log migration */
        }
        return eventsPath;
    }
    emit(eventsPath, event) {
        try {
            appendFileSync(eventsPath, `${JSON.stringify(event)}\n`);
        }
        catch (caughtError) {
            logCaughtError("cli/ProjectRouterEventBusProvider.ProjectRouterEventBusProvider.emit:46", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: event?.sessionId, turnId: event?.turnId }));
            // Router decisions must not fail because the optional event log is unavailable.
        }
        if (event.type !== "pilotdeck_router_retry_progress")
            return;
        try {
            this.options.onRetryProgress?.(event);
        }
        catch (caughtError) {
            logCaughtError("cli/ProjectRouterEventBusProvider.ProjectRouterEventBusProvider.emit:52", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: event?.sessionId, turnId: event?.turnId }));
            // A live Gateway observer must not alter the router retry path.
        }
    }
}
