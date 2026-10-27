import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
const WORKFLOW_EVENT_TYPES = new Set([
    "run_created",
    "run_started",
    "run_paused",
    "run_resumed",
    "run_cancel_requested",
    "step_started",
    "step_completed",
    "step_failed",
    "step_unknown",
    "run_completed",
    "run_failed",
    "run_cancelled",
    "run_unknown",
]);
/**
 * Local durable EventStore for a caller-owned workflow scope.
 *
 * It serializes writes made through this instance. Cross-process coordination
 * deliberately remains a caller concern; this provider does not claim a
 * distributed workflow lease.
 */
export class JsonlWorkflowEventStore {
    directory;
    tails = new Map();
    constructor(options) {
        this.directory = resolve(options.directory);
    }
    create(event) {
        return this.serialize(event.runId, async () => {
            await mkdir(this.directory, { recursive: true });
            const committed = { ...structuredClone(event), sequence: 1 };
            try {
                await writeFile(this.filePath(event.runId), `${JSON.stringify(committed)}\n`, { encoding: "utf8", flag: "wx" });
            }
            catch (error) {
                logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:48 JsonlWorkflowEventStore.create", error, {});
                if (isAlreadyExists(error))
                    throw new Error(`Workflow run ${event.runId} already exists.`);
                throw error;
            }
            return structuredClone(committed);
        });
    }
    append(event) {
        if (event.type === "run_created") {
            return Promise.reject(new Error("Workflow run_created must use WorkflowEventStore.create()."));
        }
        return this.serialize(event.runId, async () => {
            const events = await this.readUnchecked(event.runId);
            const created = events[0];
            if (!created || created.type !== "run_created") {
                throw new Error(`Workflow run ${event.runId} has no durable creation event.`);
            }
            if (created.ownerId !== event.ownerId) {
                throw new Error(`Workflow run ${event.runId} belongs to a different owner.`);
            }
            const committed = { ...structuredClone(event), sequence: events.at(-1).sequence + 1 };
            await appendFile(this.filePath(event.runId), `${JSON.stringify(committed)}\n`, "utf8");
            return structuredClone(committed);
        });
    }
    async read(runId) {
        await this.tails.get(runId);
        return this.readUnchecked(runId);
    }
    serialize(runId, operation) {
        const previous = this.tails.get(runId) ?? Promise.resolve();
        const result = previous.then(operation);
        this.tails.set(runId, result.then(() => undefined, (caughtError) => { logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:85 JsonlWorkflowEventStore.serialize rejection continuation", caughtError, { runId: runId }); return undefined; }));
        return result;
    }
    async readUnchecked(runId) {
        let source;
        try {
            source = await readFile(this.filePath(runId), "utf8");
        }
        catch (error) {
            logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:91 JsonlWorkflowEventStore.readUnchecked", error, { runId: runId }, { expected: isMissing(error) });
            if (isMissing(error))
                return [];
            throw error;
        }
        const events = source.split("\n").filter(Boolean).map((line, index) => parseEvent(line, runId, index + 1));
        validateSequence(events, runId);
        return structuredClone(events);
    }
    filePath(runId) {
        if (!runId)
            throw new TypeError("Workflow runId is required.");
        return join(this.directory, `${Buffer.from(runId, "utf8").toString("base64url")}.jsonl`);
    }
}
function parseEvent(line, expectedRunId, lineNumber) {
    let value;
    try {
        value = JSON.parse(line);
    }
    catch (error) {
        logCaughtError("src/workflow/storage/JsonlWorkflowEventStore.ts:110 parseEvent", error, {});
        throw new Error(`Workflow event log for ${expectedRunId} contains invalid JSON at line ${lineNumber}.`, { cause: error });
    }
    if (!isRecord(value)
        || value.runId !== expectedRunId
        || typeof value.ownerId !== "string"
        || typeof value.type !== "string"
        || !WORKFLOW_EVENT_TYPES.has(value.type)
        || !Number.isSafeInteger(value.sequence)
        || typeof value.sequence !== "number"
        || value.sequence < 1) {
        throw new Error(`Workflow event log for ${expectedRunId} contains an invalid event at line ${lineNumber}.`);
    }
    return value;
}
function validateSequence(events, runId) {
    if (events.length === 0)
        return;
    if (events[0]?.type !== "run_created") {
        throw new Error(`Workflow event log for ${runId} does not begin with run_created.`);
    }
    for (const [index, event] of events.entries()) {
        if (event.sequence !== index + 1) {
            throw new Error(`Workflow event log for ${runId} has a non-contiguous sequence at ${event.sequence}.`);
        }
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isAlreadyExists(error) {
    return isNodeError(error, "EEXIST");
}
function isMissing(error) {
    return isNodeError(error, "ENOENT");
}
function isNodeError(error, code) {
    return typeof error === "object" && error !== null && "code" in error && error.code === code;
}
