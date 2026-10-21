import type { CanonicalMessage } from "../../model/protocol/canonical.js";
import type { FirstSendRequest, FollowupRequest, RemoteTarget } from "./A2AClientAdapter.js";

// A2A 1.0 ProtoJSON: spec 173695755607e884aa9acf8ce4feed90e32727a1,
// SDK codec 29417a5bb4038f804f310ce4fffd267a9375aa90. No wire or task ownership.
export type Result<T> = { ok: true; value: T } | { ok: false; issue: { path: string; reason: string } };
export type PartSource = { index: number; content: "text" | "url" | "raw" | "data"; value?: unknown; filename?: string; mediaType?: string;
  metadata?: Record<string, unknown>; extensions?: string[] };
type Content = { canonical: CanonicalMessage; parts: PartSource[]; usage: { availability: "unavailable" } };
export type A2ATaskContent = Readonly<{
  kind: "supported"; taskId: string; contextId?: string;
  statusMessage?: A2AMappedMessage;
  history?: readonly A2AMappedMessage[];
  artifacts: readonly Readonly<{
    index: number; artifactId: string; canonical: CanonicalMessage; parts: readonly PartSource[];
    name?: string; description?: string; metadata?: Readonly<Record<string, unknown>>; extensions?: readonly string[];
  }>[];
  usage: Readonly<{ availability: "unavailable" }>;
}> | Readonly<{
  kind: "unsupported"; taskId: string; contextId?: string; issue: Readonly<{ path: string; reason: string }>;
}>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function isA2AFirstSendRequest(value: unknown): value is FirstSendRequest {
  if (!exact(value, ["message", "configuration"]) || !exact(value.message, ["messageId", "role", "parts"])
    || typeof value.message.messageId !== "string" || !value.message.messageId.trim()
    || value.message.role !== "ROLE_USER" || !Array.isArray(value.message.parts)
    || !value.message.parts.length || !mapA2AMessage(value.message).ok
    || !exact(value.configuration, ["acceptedOutputModes", "historyLength", "returnImmediately"])) return false;
  const config = value.configuration;
  return Array.isArray(config.acceptedOutputModes) && config.acceptedOutputModes.length > 0
    && config.acceptedOutputModes.every(mode => typeof mode === "string" && mode.trim())
    && Number.isSafeInteger(config.historyLength) && (config.historyLength as number) >= 0 && config.returnImmediately === true
    && Buffer.byteLength(JSON.stringify(value), "utf8") <= 1024 * 1024;
}

export function isA2AFollowupRequest(value: unknown, target: RemoteTarget): value is FollowupRequest {
  if (!exact(value, ["message", "configuration"])) return false;
  const keys = ["messageId", "role", "taskId", "parts", ...(target.remote.contextId === undefined ? [] : ["contextId"])];
  if (!exact(value.message, keys) || value.message.taskId !== target.remote.taskId
    || value.message.contextId !== target.remote.contextId) return false;
  return isA2AFirstSendRequest({ message: { messageId: value.message.messageId, role: value.message.role, parts: value.message.parts },
    configuration: value.configuration }) && Buffer.byteLength(JSON.stringify(value), "utf8") <= 1024 * 1024;
}

function invalid(path: string, reason: string): { ok: false; issue: { path: string; reason: string } } {
  return { ok: false, issue: { path, reason } };
}

function json(value: unknown, ancestors = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object" || ancestors.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
  ancestors.add(value);
  const valid = Object.values(value).every(item => json(item, ancestors));
  ancestors.delete(value);
  return valid;
}

function envelope(value: Record<string, unknown>, path: string): Result<{
  metadata?: Record<string, unknown>; extensions?: string[];
}> {
  if (value.metadata !== undefined && (!record(value.metadata) || !json(value.metadata))) {
    return invalid(`${path}.metadata`, "Expected JSON object metadata");
  }
  if (value.extensions !== undefined && (!Array.isArray(value.extensions)
    || !value.extensions.every(item => typeof item === "string"))) return invalid(`${path}.extensions`, "Expected URI string array");
  return { ok: true, value: {
    ...(value.metadata === undefined ? {} : { metadata: structuredClone(value.metadata as Record<string, unknown>) }),
    ...(value.extensions === undefined ? {} : { extensions: [...value.extensions as string[]] }),
  } };
}

function content(value: unknown, role: "user" | "assistant", path: string): Result<Content> {
  if (!Array.isArray(value) || !value.length) return invalid(path, "Expected at least one part");
  const blocks: CanonicalMessage["content"] = [];
  const parts: PartSource[] = [];
  for (const [index, part] of value.entries()) {
    const location = `${path}[${index}]`;
    if (!record(part)) return invalid(location, "Expected a part object");
    const cases = ["text", "url", "raw", "data"].filter(key => Object.hasOwn(part, key));
    if (cases.length !== 1 || Object.hasOwn(part, "kind") || Object.hasOwn(part, "content")) {
      return invalid(location, "Expected exactly one A2A 1.0 ProtoJSON part content");
    }
    const kind = cases[0] as PartSource["content"];
    if (kind === "data" ? !json(part.data) : typeof part[kind] !== "string"
      || kind === "url" && !part.url) return invalid(location, "Invalid part content");
    if (kind === "raw" && (typeof part.raw !== "string" || !/^[A-Za-z0-9+/_-]*={0,2}$/.test(part.raw)
      || part.raw.replace(/=+$/, "").length % 4 === 1 || part.raw.includes("=") && part.raw.length % 4 !== 0
      || part.raw.endsWith("==") && part.raw.replace(/=+$/, "").length % 4 !== 2
      || part.raw.endsWith("=") && !part.raw.endsWith("==") && part.raw.replace(/=+$/, "").length % 4 !== 3)) {
      return invalid(location, "Expected valid base64 raw content");
    }
    if (part.filename !== undefined && typeof part.filename !== "string"
      || part.mediaType !== undefined && typeof part.mediaType !== "string") return invalid(location, "Invalid filename or mediaType");
    const extra = envelope(part, location);
    if (!extra.ok) return extra;
    // URL content remains an explicit reference, including media URLs. It is never materialized.
    const text = kind === "text" ? part.text as string : kind === "data" ? JSON.stringify(part.data)
      : kind === "raw" ? `[Inline resource content]\nBase64: ${part.raw}`
        + (part.filename ? `\nFilename: ${part.filename}` : "") + (part.mediaType ? `\nMedia type: ${part.mediaType}` : "")
      : `[Remote resource reference]\nURI: ${part.url}`
      + (part.filename ? `\nFilename: ${part.filename}` : "") + (part.mediaType ? `\nMedia type: ${part.mediaType}` : "");
    blocks.push({ type: "text", text });
    parts.push({ index, content: kind, value: structuredClone(part[kind]), ...(part.filename === undefined ? {} : { filename: part.filename as string }),
      ...(part.mediaType === undefined ? {} : { mediaType: part.mediaType as string }),
      ...(extra.value.metadata === undefined ? {} : { metadata: extra.value.metadata }),
      ...(extra.value.extensions === undefined ? {} : { extensions: extra.value.extensions }) });
  }
  return { ok: true, value: { canonical: { role, content: blocks }, parts, usage: { availability: "unavailable" } } };
}

function immutable<T>(value: T): T {
  if (value && typeof value === "object") { Object.values(value).forEach(immutable); Object.freeze(value); }
  return value;
}

export function isA2AMessage(value: unknown): value is Record<string, unknown> {
  return record(value) && mapA2AMessage(value).ok;
}

export function isA2AArtifact(value: unknown): value is Record<string, unknown> {
  return record(value) && typeof value.artifactId === "string" && Boolean(value.artifactId.trim())
    && (value.name === undefined || typeof value.name === "string")
    && (value.description === undefined || typeof value.description === "string")
    && envelope(value, "artifact").ok && content(value.parts, "assistant", "artifact.parts").ok;
}

export function isA2ATaskStatus(value: unknown): value is Record<string, unknown> {
  return record(value) && ["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
    "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"].includes(value.state as string)
    && (value.timestamp === undefined || typeof value.timestamp === "string" && Number.isFinite(Date.parse(value.timestamp)))
    && (value.message === undefined || isA2AMessage(value.message));
}

/** One response snapshot, never an artifact chunk or a complete task history. */
export function mapA2ATaskArtifacts(input: unknown): Result<A2ATaskContent> {
  if (!record(input) || typeof input.id !== "string" || !input.id.trim()
    || input.contextId !== undefined && (typeof input.contextId !== "string" || !input.contextId.trim())) {
    return invalid("task", "Missing real task identity");
  }
  const identity = { taskId: input.id, ...(input.contextId === undefined ? {} : { contextId: input.contextId as string }) };
  const unsupported = (path: string, reason: string): Result<A2ATaskContent> =>
    immutable({ ok: true, value: { kind: "unsupported", ...identity, issue: { path, reason } } });
  if (input.artifacts !== undefined && !Array.isArray(input.artifacts)) return unsupported("task.artifacts", "Expected artifact array");
  const artifacts: Extract<A2ATaskContent, { kind: "supported" }>["artifacts"][number][] = [];
  let statusMessage: A2AMappedMessage | undefined;
  if (record(input.status) && input.status.message !== undefined) {
    const mapped = mapA2AMessage(input.status.message);
    if (!mapped.ok) return unsupported(`task.status.${mapped.issue.path}`, mapped.issue.reason);
    if (mapped.value.source.taskId !== undefined && mapped.value.source.taskId !== input.id
      || mapped.value.source.contextId !== undefined && mapped.value.source.contextId !== input.contextId) {
      return unsupported("task.status.message", "Message task/context identity mismatch");
    }
    statusMessage = mapped.value;
  }
  const history: A2AMappedMessage[] = [];
  if (input.history !== undefined) {
    if (!Array.isArray(input.history)) return unsupported("task.history", "Expected message array");
    for (const [index, message] of input.history.entries()) {
      const mapped = mapA2AMessage(message);
      if (!mapped.ok) return unsupported(`task.history[${index}].${mapped.issue.path}`, mapped.issue.reason);
      if (mapped.value.source.taskId !== undefined && mapped.value.source.taskId !== input.id
        || mapped.value.source.contextId !== undefined && mapped.value.source.contextId !== input.contextId) {
        return unsupported(`task.history[${index}]`, "Message task/context identity mismatch");
      }
      history.push(mapped.value);
    }
  }
  const seen = new Set<string>();
  for (const [index, artifact] of (input.artifacts ?? []).entries()) {
    const path = `task.artifacts[${index}]`;
    if (!record(artifact) || typeof artifact.artifactId !== "string" || !artifact.artifactId.trim() || seen.has(artifact.artifactId)) {
      return unsupported(`${path}.artifactId`, "Expected a unique real artifact identity");
    }
    seen.add(artifact.artifactId);
    if (artifact.name !== undefined && typeof artifact.name !== "string"
      || artifact.description !== undefined && typeof artifact.description !== "string") return unsupported(path, "Invalid artifact description");
    const extra = envelope(artifact, path);
    if (!extra.ok) return unsupported(extra.issue.path, extra.issue.reason);
    const mapped = content(artifact.parts, "assistant", `${path}.parts`);
    if (!mapped.ok) return unsupported(mapped.issue.path, mapped.issue.reason);
    artifacts.push({ index, artifactId: artifact.artifactId, canonical: mapped.value.canonical, parts: mapped.value.parts,
      ...(artifact.name === undefined ? {} : { name: artifact.name as string }),
      ...(artifact.description === undefined ? {} : { description: artifact.description as string }), ...extra.value });
  }
  return immutable({ ok: true, value: { kind: "supported", ...identity, artifacts,
    ...(statusMessage === undefined ? {} : { statusMessage }), ...(input.history === undefined ? {} : { history }),
    usage: { availability: "unavailable" } } });
}

export type A2AMappedMessage = Content & { source: {
  kind: "message"; messageId: string; contextId?: string; taskId?: string; referenceTaskIds?: string[];
  metadata?: Record<string, unknown>; extensions?: string[];
} };

/** One immutable ProtoJSON message conversion. A direct message remains a message, never a task. */
export function mapA2AMessage(input: unknown): Result<A2AMappedMessage> {
  if (!record(input) || typeof input.messageId !== "string" || !input.messageId.trim()) return invalid("message.messageId", "Missing real message identity");
  if (input.role !== "ROLE_USER" && input.role !== "ROLE_AGENT") return invalid("message.role", "Expected A2A 1.0 ProtoJSON role");
  for (const key of ["contextId", "taskId"]) {
    if (input[key] !== undefined && (typeof input[key] !== "string" || !input[key])) return invalid(`message.${key}`, "Expected nonempty identity");
  }
  if (input.role === "ROLE_AGENT" && !input.contextId) return invalid("message.contextId", "Agent messages require their real context identity");
  if (input.referenceTaskIds !== undefined && (!Array.isArray(input.referenceTaskIds)
    || !input.referenceTaskIds.every(item => typeof item === "string" && item))) return invalid("message.referenceTaskIds", "Invalid task references");
  const extra = envelope(input, "message"); if (!extra.ok) return extra;
  const mapped = content(input.parts, input.role === "ROLE_USER" ? "user" : "assistant", "message.parts");
  if (!mapped.ok) return mapped;
  return { ok: true, value: { ...mapped.value, source: { kind: "message", messageId: input.messageId,
    ...(input.contextId === undefined ? {} : { contextId: input.contextId as string }),
    ...(input.taskId === undefined ? {} : { taskId: input.taskId as string }),
    ...(input.referenceTaskIds === undefined ? {} : { referenceTaskIds: [...input.referenceTaskIds as string[]] }), ...extra.value } } };
}

/** Preserves one artifact delta. append/lastChunk do not certify stream completeness or task completion. */
export function mapA2AArtifactUpdate(input: unknown): Result<Content & { source: {
  kind: "artifact_update"; taskId: string; contextId: string; artifactId: string;
  append: boolean; lastChunk: boolean; name?: string; description?: string;
  metadata?: Record<string, unknown>; extensions?: string[]; eventMetadata?: Record<string, unknown>;
} }> {
  if (!record(input) || typeof input.taskId !== "string" || !input.taskId.trim()
    || typeof input.contextId !== "string" || !input.contextId.trim()) return invalid("update", "Missing real task/context identity");
  const artifact = input.artifact;
  if (!record(artifact) || typeof artifact.artifactId !== "string" || !artifact.artifactId.trim()) return invalid("update.artifact", "Missing real artifact identity");
  for (const key of ["append", "lastChunk"]) {
    if (input[key] !== undefined && typeof input[key] !== "boolean") return invalid(`update.${key}`, "Expected boolean");
  }
  for (const key of ["name", "description"]) {
    if (artifact[key] !== undefined && typeof artifact[key] !== "string") return invalid(`update.artifact.${key}`, "Expected string");
  }
  const extra = envelope(artifact, "update.artifact"); if (!extra.ok) return extra;
  const event = envelope(input, "update"); if (!event.ok) return event;
  const mapped = content(artifact.parts, "assistant", "update.artifact.parts"); if (!mapped.ok) return mapped;
  return { ok: true, value: { ...mapped.value, source: { kind: "artifact_update", taskId: input.taskId, contextId: input.contextId,
    artifactId: artifact.artifactId, append: input.append === true, lastChunk: input.lastChunk === true,
    ...(artifact.name === undefined ? {} : { name: artifact.name as string }),
    ...(artifact.description === undefined ? {} : { description: artifact.description as string }), ...extra.value,
    ...(event.value.metadata === undefined ? {} : { eventMetadata: event.value.metadata }) } } };
}
