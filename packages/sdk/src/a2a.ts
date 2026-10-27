import { randomUUID } from "node:crypto";

export type A2AJson = null | boolean | number | string | A2AJson[] | { [key: string]: A2AJson };
type PartAttributes = { filename?: string; mediaType?: string; metadata?: Record<string, A2AJson> };
export type A2APart = PartAttributes & (
  | { text: string; url?: never; raw?: never; data?: never }
  | { url: string; text?: never; raw?: never; data?: never }
  | { raw: string; text?: never; url?: never; data?: never }
  | { data: A2AJson; text?: never; url?: never; raw?: never });
export type A2AMessage = { messageId: string; role: "ROLE_USER" | "ROLE_AGENT"; parts: A2APart[];
  taskId?: string; contextId?: string; referenceTaskIds?: string[]; metadata?: Record<string, A2AJson>; extensions?: string[] };
export type A2ATaskState = "TASK_STATE_SUBMITTED" | "TASK_STATE_WORKING" | "TASK_STATE_COMPLETED" | "TASK_STATE_FAILED"
  | "TASK_STATE_CANCELED" | "TASK_STATE_INPUT_REQUIRED" | "TASK_STATE_REJECTED" | "TASK_STATE_AUTH_REQUIRED";
export type A2ATaskStatus = { state: A2ATaskState; message?: A2AMessage; timestamp?: string };
export type A2AArtifact = { artifactId: string; parts: A2APart[]; name?: string; description?: string;
  metadata?: Record<string, A2AJson>; extensions?: string[] };
export type A2ATask = { id: string; contextId: string; status: A2ATaskStatus; artifacts?: A2AArtifact[];
  history?: A2AMessage[]; metadata?: Record<string, A2AJson> };
export type A2ASendRequest = { message: A2AMessage; configuration?: { acceptedOutputModes?: string[];
  historyLength?: number; returnImmediately?: boolean }; metadata?: Record<string, A2AJson> };
export type A2ASendResult = { task: A2ATask; message?: never } | { message: A2AMessage; task?: never };
export type A2AStreamEvent = A2ASendResult
  | { statusUpdate: { taskId: string; contextId: string; status: A2ATaskStatus; metadata?: Record<string, A2AJson> } }
  | { artifactUpdate: { taskId: string; contextId: string; artifact: A2AArtifact; append?: boolean; lastChunk?: boolean;
    metadata?: Record<string, A2AJson> } };
export type A2AAgentCard = { name: string; description: string; version: string; capabilities: { streaming?: boolean;
  [key: string]: unknown }; supportedInterfaces: { url: string; protocolBinding: string; protocolVersion: string }[];
  skills: { id: string; name: string; description: string; tags: string[]; [key: string]: unknown }[];
  defaultInputModes: string[]; defaultOutputModes: string[]; [key: string]: unknown };
export type A2ACallOptions = { signal?: AbortSignal; timeoutMs?: number };

export class A2ARequestError extends Error {
  constructor(message: string, readonly dispatch: "not_sent" | "attempted", readonly result: "rejected" | "unknown",
    readonly rpcCode?: number, options?: ErrorOptions, readonly rpcData?: Record<string, unknown>) { super(message, options); this.name = "A2ARequestError"; }
}

const states = new Set<string>(["TASK_STATE_SUBMITTED", "TASK_STATE_WORKING", "TASK_STATE_COMPLETED", "TASK_STATE_FAILED",
  "TASK_STATE_CANCELED", "TASK_STATE_INPUT_REQUIRED", "TASK_STATE_REJECTED", "TASK_STATE_AUTH_REQUIRED"]);
const terminals = new Set<string>(["TASK_STATE_COMPLETED", "TASK_STATE_FAILED", "TASK_STATE_CANCELED", "TASK_STATE_REJECTED"]);
const interrupted = new Set<string>(["TASK_STATE_INPUT_REQUIRED", "TASK_STATE_AUTH_REQUIRED"]);
function record(value: unknown): value is Record<string, unknown> { return value !== null && typeof value === "object" && !Array.isArray(value); }
function text(value: unknown): value is string { return typeof value === "string" && Boolean(value.trim()); }
function json(value: unknown, ancestors = new Set<object>()): boolean {
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (!value || typeof value !== "object" || ancestors.has(value)
    || !Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
  ancestors.add(value);
  const valid = Object.values(value).every(item => json(item, ancestors));
  ancestors.delete(value); return valid;
}
function part(value: unknown): boolean {
  if (!record(value)) return false;
  const keys = ["text", "url", "raw", "data"].filter(key => Object.hasOwn(value, key));
  if (keys.length !== 1 || "content" in value || "kind" in value) return false;
  const key = keys[0];
  return (key === "data" ? json(value.data) : typeof value[key] === "string" && (key !== "url" || Boolean(value.url))
    && (key !== "raw" || typeof value.raw === "string" && /^[A-Za-z0-9+/_-]*={0,2}$/.test(value.raw)
      && value.raw.replace(/=+$/, "").length % 4 !== 1 && (!value.raw.includes("=") || value.raw.length % 4 === 0)
      && (!value.raw.endsWith("==") || value.raw.replace(/=+$/, "").length % 4 === 2)
      && (!value.raw.endsWith("=") || value.raw.endsWith("==") || value.raw.replace(/=+$/, "").length % 4 === 3)))
    && ["filename", "mediaType"].every(name => value[name] === undefined || typeof value[name] === "string")
    && (value.metadata === undefined || record(value.metadata) && json(value.metadata));
}
function strings(value: unknown): value is string[] { return Array.isArray(value) && value.every(item => typeof item === "string"); }
function metadata(value: unknown): boolean { return value === undefined || record(value) && json(value); }
function message(value: unknown): value is A2AMessage {
  return record(value) && text(value.messageId) && ["ROLE_USER", "ROLE_AGENT"].includes(value.role as string)
    && Array.isArray(value.parts) && value.parts.length > 0 && value.parts.every(part)
    && ["taskId", "contextId"].every(key => value[key] === undefined || text(value[key]))
    && (value.role !== "ROLE_AGENT" || text(value.contextId))
    && (value.referenceTaskIds === undefined || strings(value.referenceTaskIds))
    && (value.extensions === undefined || strings(value.extensions)) && metadata(value.metadata);
}
function status(value: unknown): boolean {
  return record(value) && states.has(value.state as string) && (value.message === undefined || message(value.message))
    && (value.timestamp === undefined || typeof value.timestamp === "string");
}
function artifact(value: unknown): boolean {
  return record(value) && text(value.artifactId) && Array.isArray(value.parts) && value.parts.length > 0 && value.parts.every(part)
    && ["name", "description"].every(key => value[key] === undefined || typeof value[key] === "string")
    && metadata(value.metadata) && (value.extensions === undefined || strings(value.extensions));
}
function messageIdentity(value: unknown, taskId: unknown, contextId: unknown): boolean {
  return value === undefined || message(value) && (value.taskId === undefined || value.taskId === taskId)
    && (value.contextId === undefined || value.contextId === contextId);
}
function task(value: unknown): value is A2ATask {
  return record(value) && text(value.id) && text(value.contextId) && status(value.status)
    && record(value.status) && messageIdentity(value.status.message, value.id, value.contextId)
    && (value.history === undefined || Array.isArray(value.history) && value.history.every(item => message(item) && messageIdentity(item, value.id, value.contextId)))
    && (value.artifacts === undefined || Array.isArray(value.artifacts) && value.artifacts.every(artifact)) && metadata(value.metadata);
}
function agentCard(value: unknown): value is A2AAgentCard {
  return record(value) && text(value.name) && typeof value.description === "string" && typeof value.version === "string"
    && record(value.capabilities) && (value.capabilities.streaming === undefined || typeof value.capabilities.streaming === "boolean")
    && Array.isArray(value.supportedInterfaces) && value.supportedInterfaces.every(item => record(item)
      && text(item.url) && text(item.protocolBinding) && text(item.protocolVersion))
    && Array.isArray(value.skills) && value.skills.every(item => record(item) && text(item.id) && text(item.name)
      && typeof item.description === "string" && strings(item.tags))
    && strings(value.defaultInputModes) && strings(value.defaultOutputModes);
}
function sendResult(value: unknown): value is A2ASendResult {
  return record(value) && Object.keys(value).length === 1 && (task(value.task) || message(value.message));
}
function streamEvent(value: unknown): value is A2AStreamEvent {
  if (sendResult(value)) return true;
  if (!record(value) || Object.keys(value).length !== 1) return false;
  const item = value.statusUpdate ?? value.artifactUpdate;
  return record(item) && text(item.taskId) && text(item.contextId) && metadata(item.metadata)
    && (value.statusUpdate !== undefined ? status(item.status) && record(item.status) && messageIdentity(item.status.message, item.taskId, item.contextId) : artifact(item.artifact)
      && ["append", "lastChunk"].every(key => item[key] === undefined || typeof item[key] === "boolean"));
}
function historyLength(value: unknown): void {
  if (value !== undefined && (!Number.isSafeInteger(value) || (value as number) < 0)) throw new A2ARequestError("Invalid historyLength", "not_sent", "rejected");
}

/** A2A 1.0 JSON-RPC client. Each call sends at most once; transport loss remains unknown. */
export function createA2AClient(options: { endpoint: string; cardUrl?: string; headers?: Record<string, string>;
  fetch?: typeof fetch; timeoutMs?: number; maxResponseBytes?: number }) {
  const endpoint = new URL(options.endpoint);
  if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.hash) throw new Error("Invalid A2A endpoint");
  const cardUrl = new URL(options.cardUrl ?? "/.well-known/agent-card.json", endpoint);
  if (cardUrl.origin !== endpoint.origin) throw new Error("A2A card must use the endpoint origin");
  const fetchImpl = options.fetch ?? fetch;
  const headers = new Headers(options.headers);
  for (const name of ["content-type", "accept", "a2a-version", "host"]) headers.delete(name);
  headers.set("A2A-Version", "1.0");
  const maxBytes = options.maxResponseBytes ?? 4 * 1024 * 1024;
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error("Invalid A2A response capacity");
  let card: A2AAgentCard | undefined;
  const controllers = new Set<AbortController>();
  let closed = false;

  const open = async (body: unknown, call: A2ACallOptions, streaming = false) => {
    if (closed) throw new A2ARequestError("A2A client is closed", "not_sent", "rejected");
    if (call.signal?.aborted) throw new A2ARequestError("A2A call aborted", "not_sent", "rejected", undefined, { cause: call.signal.reason });
    const timeoutMs = call.timeoutMs ?? options.timeoutMs ?? 45000;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) throw new A2ARequestError("Invalid timeout", "not_sent", "rejected");
    const controller = new AbortController(); controllers.add(controller);
    const abort = () => controller.abort(call.signal?.reason);
    call.signal?.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => controller.abort(new Error("A2A call deadline exceeded")), timeoutMs);
    const release = () => { clearTimeout(timer); call.signal?.removeEventListener("abort", abort); controllers.delete(controller); };
    try {
      const requestHeaders = new Headers(headers);
      requestHeaders.set("Accept", streaming ? "text/event-stream" : "application/json");
      if (body !== undefined) requestHeaders.set("Content-Type", "application/json");
      const response = await fetchImpl(body === undefined ? cardUrl : endpoint, { method: body === undefined ? "GET" : "POST",
        headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal,
        redirect: "error", credentials: "omit" });
      if (!response.ok) {
        await response.body?.cancel();
        throw new A2ARequestError(`A2A HTTP ${response.status}`, "attempted", response.status === 401 || response.status === 403 ? "rejected" : "unknown");
      }
      const media = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
      if (media !== (streaming ? "text/event-stream" : "application/json") || !response.body) {
        await response.body?.cancel(); throw new A2ARequestError("Invalid A2A response content type", "attempted", "unknown");
      }
      return { response, release };
    } catch (cause) {
      release();
      if (cause instanceof A2ARequestError) throw cause;
      throw new A2ARequestError("A2A transport result unknown; do not resend automatically", "attempted", "unknown", undefined, { cause });
    }
  };
  const unwrap = (value: unknown, id: string): unknown => {
    if (!record(value) || value.jsonrpc !== "2.0" || value.id !== id
      || Number(Object.hasOwn(value, "result")) + Number(Object.hasOwn(value, "error")) !== 1) throw new A2ARequestError("Invalid A2A envelope", "attempted", "unknown");
    if (record(value.error)) {
      const data = record(value.error.data) ? value.error.data : undefined;
      throw new A2ARequestError(typeof value.error.message === "string" ? value.error.message : "A2A request rejected",
        "attempted", data?.execution === "result_unknown" ? "unknown" : "rejected",
        typeof value.error.code === "number" ? value.error.code : undefined, undefined, data);
    }
    return value.result;
  };
  const request = async (method: string | undefined, params: unknown, call: A2ACallOptions): Promise<unknown> => {
    const id = randomUUID();
    const { response, release } = await open(method === undefined ? undefined : { jsonrpc: "2.0", id, method, params }, call);
    const reader = response.body!.getReader();
    try {
      const chunks: Uint8Array[] = []; let bytes = 0;
      while (true) { const next = await reader.read(); if (next.done) break; bytes += next.value.length;
        if (bytes > maxBytes) throw new Error("A2A response capacity exceeded"); chunks.push(next.value); }
      const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      return method === undefined ? value : unwrap(value, id);
    } catch (cause) {
      if (cause instanceof A2ARequestError) throw cause;
      throw new A2ARequestError("A2A response unknown", "attempted", "unknown", undefined, { cause });
    } finally { try { await reader.cancel(); } finally { reader.releaseLock(); release(); } }
  };
  const validateSend = (input: A2ASendRequest) => {
    historyLength(input.configuration?.historyLength);
    if (!message(input.message) || input.message.role !== "ROLE_USER") throw new A2ARequestError("Invalid user message", "not_sent", "rejected");
  };
  async function* stream(method: string, params: unknown, call: A2ACallOptions): AsyncGenerator<A2AStreamEvent> {
    if (card && card.capabilities.streaming !== true) throw new A2ARequestError("A2A streaming capability unavailable", "not_sent", "rejected");
    const id = randomUUID(); const { response, release } = await open({ jsonrpc: "2.0", id, method, params }, call, true);
    const reader = response.body!.getReader(); const decoder = new TextDecoder("utf-8", { fatal: true });
    let buffer = ""; let complete = false; let identity: { taskId: string; contextId: string } | undefined;
    let first = true; let completedState: string | undefined; let finalSnapshot = false;
    const decode = (frame: string): A2AStreamEvent | undefined => {
      const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).replace(/^ /, "")).join("\n");
      if (!data) return undefined;
      const value = unwrap(JSON.parse(data), id);
      if (!streamEvent(value)) throw new Error("Invalid A2A stream event");
      if (first && !("task" in value || "message" in value)
        || !first && "message" in value) throw new Error("Invalid A2A stream lifecycle");
      if (!first && "task" in value && value.task && !terminals.has(value.task.status.state) && !interrupted.has(value.task.status.state)) {
        throw new Error("Only a final task snapshot may follow the initial task");
      }
      if (first && method === "SubscribeToTask" && (!record(params) || !("task" in value) || value.task?.id !== params.id)) {
        throw new Error("Subscription task identity mismatch");
      }
      first = false;
      const current = "task" in value && value.task ? { taskId: value.task.id, contextId: value.task.contextId }
        : "statusUpdate" in value ? value.statusUpdate : "artifactUpdate" in value ? value.artifactUpdate : undefined;
      if (current) {
        if (identity && (identity.taskId !== current.taskId || identity.contextId !== current.contextId)) throw new Error("A2A stream identity changed");
        identity = { taskId: current.taskId, contextId: current.contextId };
      }
      if (complete && (!("task" in value) || !value.task || finalSnapshot || value.task.status.state !== completedState)) {
        throw new Error("A2A event follows completed response");
      }
      if (complete) finalSnapshot = true;
      complete = "message" in value && Boolean(value.message) || "task" in value && Boolean(value.task
        && (terminals.has(value.task.status.state) || interrupted.has(value.task.status.state)))
        || "statusUpdate" in value && (terminals.has(value.statusUpdate.status.state) || interrupted.has(value.statusUpdate.status.state));
      if (complete) completedState = "task" in value ? value.task?.status.state : "statusUpdate" in value ? value.statusUpdate.status.state : undefined;
      return value;
    };
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) { buffer += decoder.decode(); break; }
        buffer += decoder.decode(next.value, { stream: true });
        if (Buffer.byteLength(buffer) > maxBytes) throw new Error("A2A stream frame capacity exceeded");
        let match: RegExpExecArray | null;
        while ((match = /\r?\n\r?\n/.exec(buffer))) {
          const frame = buffer.slice(0, match.index); buffer = buffer.slice(match.index + match[0].length);
          const event = decode(frame); if (event) yield event;
        }
      }
      if (buffer.trim() || !complete) throw new Error("A2A stream ended without a complete response");
    } catch (cause) {
      if (cause instanceof A2ARequestError) throw cause;
      throw new A2ARequestError("A2A stream result unknown; query the task before continuing", "attempted", "unknown", undefined, { cause });
    } finally { try { await reader.cancel(); } finally { reader.releaseLock(); release(); } }
  }
  return {
    async getCard(call: A2ACallOptions = {}): Promise<A2AAgentCard> {
      const wire = await request(undefined, undefined, call);
      // ProtoJSON omits empty repeated fields; expose the public card's list.
      const value = record(wire) && wire.skills === undefined ? { ...wire, skills: [] } : wire;
      if (!agentCard(value)
        || !value.supportedInterfaces.some(item => item.url === endpoint.href && item.protocolBinding === "JSONRPC" && item.protocolVersion === "1.0")) {
        throw new A2ARequestError("Unsupported A2A card/interface", "attempted", "rejected");
      }
      card = structuredClone(value); return structuredClone(card);
    },
    async sendMessage(input: A2ASendRequest, call: A2ACallOptions = {}): Promise<A2ASendResult> {
      validateSend(input); const value = await request("SendMessage", input, call);
      if (!sendResult(value)) throw new A2ARequestError("Invalid A2A send result", "attempted", "unknown"); return value;
    },
    async getTask(input: { id: string; historyLength?: number }, call: A2ACallOptions = {}): Promise<A2ATask> {
      historyLength(input.historyLength); if (!text(input.id)) throw new A2ARequestError("Invalid task identity", "not_sent", "rejected");
      const value = await request("GetTask", input, call);
      if (!task(value) || value.id !== input.id) throw new A2ARequestError("Invalid A2A task result", "attempted", "unknown"); return value;
    },
    async cancelTask(input: { id: string }, call: A2ACallOptions = {}): Promise<A2ATask> {
      if (!text(input.id)) throw new A2ARequestError("Invalid task identity", "not_sent", "rejected");
      const value = await request("CancelTask", input, call);
      if (!task(value) || value.id !== input.id) throw new A2ARequestError("Invalid A2A cancellation result", "attempted", "unknown"); return value;
    },
    sendStreamingMessage(input: A2ASendRequest, call: A2ACallOptions = {}): AsyncIterable<A2AStreamEvent> {
      validateSend(input); return stream("SendStreamingMessage", input, call);
    },
    subscribeToTask(input: { id: string }, call: A2ACallOptions = {}): AsyncIterable<A2AStreamEvent> {
      if (!text(input.id)) throw new A2ARequestError("Invalid task identity", "not_sent", "rejected"); return stream("SubscribeToTask", input, call);
    },
    dispose(): void { closed = true; for (const controller of controllers) controller.abort(new Error("A2A client disposed")); },
  };
}
export type PilotDeckA2AClient = ReturnType<typeof createA2AClient>;
