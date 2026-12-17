import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import { extractStructuredOutput } from "../../model/structuredOutput/extractStructuredOutput.js";
import type { ModelRuntime } from "../../model/ModelRuntime.js";
import type { CanonicalMessage, CanonicalModelRequest, CanonicalModelResponse, CanonicalToolCall } from "../../model/protocol/canonical.js";
import { buildReviewInput, type ReviewInput } from "./ApprovalPolicy.js";
import { inspect, inspectionTargets, inspectionTools } from "./ApprovalInvestigation.js";
import { reviewPrompt, batchPrompt, redirectPrompt, writeScopePrompt } from "./ApprovalPrompt.js";
import { scheduleReviews, type Job } from "./ApprovalScheduler.js";
import { actionKey } from "./ApprovalHistory.js";
import { preloadBashParser } from "../../tool/builtin/bash/parser.js";
import { sensitive } from "./privacy.js";

export type ReviewReason = "approved" | "denied" | "uncertain" | "manual" | "timeout" | "unavailable" | "invalid";
export type ReviewRecord = {
  reason: ReviewReason;
  explanation?: string;
  model?: string;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
  inspections?: number;
};
export type ReviewScope = {
  toolCallId: string;
  request: ReviewInput;
  signal?: AbortSignal;
  record?: ReviewRecord;
};

// Keep original inputs and user context outside plugin hook payloads.
export const approvalScope = new AsyncLocalStorage<ReviewScope | undefined>();
export type ApprovalReviewer = (scope: ReviewScope, signal?: AbortSignal) => Promise<ReviewRecord>;

const properties = { decision: { type: "string", enum: ["allow", "deny", "uncertain"] }, reason: { type: "string" } };
const verdict = { type: "object", properties, required: ["decision", "reason"], additionalProperties: false };
const batchSchema = { type: "object", required: ["decisions"], additionalProperties: false, properties: {
  decisions: { type: "array", items: { ...verdict, properties: { ...properties, id: { type: "string" } }, required: [...verdict.required, "id"] } },
} };

function parse(response: CanonicalModelResponse, size: number) {
  const output = response.content.filter(block => block.type !== "thinking");
  const block = output[0];
  if (output.length !== 1 || !block) return;
  if (!(response.finishReason === "stop" && block.type === "text") &&
    !(response.finishReason === "tool_call" && block.type === "tool_call" && block.name === "__output__")) return;
  const result = extractStructuredOutput(response);
  if (!result.ok || !result.value || typeof result.value !== "object") return;
  const data = result.value as Record<string, unknown>;
  const list = size === 1 ? [data] : Object.keys(data).length === 1 ? data.decisions : null;
  if (!Array.isArray(list) || list.length !== size) return;
  const records = new Map<string, Pick<ReviewRecord, "reason" | "explanation">>();
  for (const item of list) {
    if (!item || typeof item !== "object" || Object.keys(item).length !== (size === 1 ? 2 : 3)
      || typeof item.reason !== "string" || item.reason.length > 500) return;
    const id = size === 1 ? "1" : item.id;
    if (records.has(id) || typeof id !== "string") return;
    if (item.decision === "allow") records.set(id, { reason: "approved" });
    else if ((item.decision === "deny" || item.decision === "uncertain") && item.reason.trim()) {
      records.set(id, { reason: item.decision === "deny" ? "denied" : "uncertain",
        explanation: sensitive(item.reason) ? undefined : item.reason.replace(/[\x00-\x1f]/g, " ").slice(0, 240) });
    } else return;
  }
  const ordered = Array.from({ length: size }, (_, i) => records.get(String(i + 1)));
  return ordered.every(Boolean) ? ordered : undefined;
}

function waitForResponse<T>(work: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

type Envelope = NonNullable<ReturnType<typeof buildReviewInput>>;
type Options = {
  model: Pick<ModelRuntime, "complete" | "getCapabilities"> & Partial<Pick<ModelRuntime, "getProviderProtocol">>;
  modelRef: () => string | undefined;
  timeoutMs?: number;
  investigationMs?: number;
};

export function createApprovalReviewer(options: Options): ApprovalReviewer {
  const timeout = options.timeoutMs ?? 3000;
  const schedule = scheduleReviews<Envelope>(async (jobs: Job<Envelope>[]) => {
    const first = jobs[0]!;
    const request = first.scope.request;
    const batch = jobs.length > 1;
    let modelRef: string | undefined;
    let inputTokens = 0, outputTokens = 0, inspections = 0;
    const records = (reason: ReviewReason) => jobs.map(({ started }, i): ReviewRecord => ({
      reason, model: modelRef, durationMs: Date.now() - started, inspections,
      ...(i === 0 ? { inputTokens, outputTokens } : {}),
    }));
    const cancel = AbortSignal.any(jobs.map(job => job.cancel));
    let signal = AbortSignal.any([first.deadline, cancel]);
    try {
      const fixed = options.modelRef();
      modelRef = !fixed || fixed === "inherit" ? request.provider + "/" + request.model : fixed;
      const slash = modelRef.indexOf("/");
      if (slash <= 0 || slash === modelRef.length - 1) return records("unavailable");
      const provider = modelRef.slice(0, slash);
      const model = modelRef.slice(slash + 1);
      const capabilities = options.model.getCapabilities(provider, model);
      const protocol = options.model.getProviderProtocol?.(provider);
      const { history, workspace, platform, userIntent, incompleteHistory } = first.envelope;
      const actions = jobs.map(({ envelope }, i) => {
        const { tool, action, delegation, description } = envelope;
        return { id: String(i + 1), tool, action, delegation, description };
      });
      if (["bash", "terminal", "task_create"].includes(request.toolName)) {
        await waitForResponse(preloadBashParser(), signal);
      }
      const { paths, required, unresolved, fileWriteTargets } = inspectionTargets(request);
      if (unresolved) return records("uncertain");
      const guidance = batch ? batchPrompt : fileWriteTargets ? redirectPrompt : undefined;
      const systemPrompt = guidance ? reviewPrompt + "\n" + guidance : reviewPrompt;
      const checked: { call: CanonicalToolCall; evidence: unknown }[] = [];
      const text = (value: unknown): CanonicalMessage => ({ role: "user", content: [{ type: "text", text: JSON.stringify(value) }] });
      const messages: CanonicalMessage[] = [text({ workspace, platform, incompleteHistory }), ...history.map(text),
        text({ userIntent, pending: batch ? actions : actions[0], fileWriteTargets,
          requiredChecks: required.size ? Object.fromEntries(required) : undefined })];
      const complete = async (body: Pick<CanonicalModelRequest,
        "systemPrompt" | "messages" | "tools" | "toolChoice" | "outputSchema">) => {
        signal.throwIfAborted();
        const response = await waitForResponse(options.model.complete({
          provider, model, ...body,
          // Some endpoints count hidden reasoning against this ceiling even
          // when thinking is off. The wall-clock budget still applies.
          maxOutputTokens: Math.max(512, 128 * jobs.length),
          thinking: { enabled: false, mode: "off" },
          metadata: { purpose: "permission_review" },
        }, { signal, requestMaxRetries: 0, requestContext: { purpose: "permission-review" } }), signal);
        signal.throwIfAborted();
        inputTokens += response.usage?.inputTokens ?? 0;
        outputTokens += response.usage?.outputTokens ?? 0;
        return response;
      };
      for (let round = 0; round <= 2; round++) {
        signal.throwIfAborted();
        const investigate = paths.size > 0 && !batch && round < 2 && inspections < 4 && capabilities.supportsToolUse;
        const needCheck = required.values().next().value;
        if (needCheck && !investigate) return records("uncertain");
        const schema = batch ? batchSchema : verdict;
        // Never pair a forced inspection with a forced verdict. Some
        // providers otherwise skip inspection to satisfy the output schema.
        const tools = investigate ? inspectionTools(required) : undefined;
        const googleTools = tools && !needCheck && protocol === "google";
        const structured = !needCheck && !googleTools && capabilities.supportsJsonSchema;
        const response = await complete({
          systemPrompt, messages: [...messages],
          ...(tools ? { tools: googleTools ? [...tools,
            { name: "__output__", description: "Submit your final verdict.", inputSchema: schema }] : tools } : {}),
          ...(needCheck ? { toolChoice: { type: "tool" as const, name: needCheck } } : {}),
          ...(structured ? { outputSchema: { name: "permission_review", schema,
            strict: !(investigate && protocol === "anthropic") } } : {}),
        });
        const output = response.content.filter(block => block.type !== "thinking");
        const calls = output.filter(block => block.type === "tool_call" && block.name !== "__output__");
        if (!calls.length) {
          const decisions = parse(response, jobs.length);
          if (needCheck && decisions?.[0]?.reason !== "denied") return records("uncertain");
          // A long command can distract a reviewer from a short no-write
          // constraint. Check just that effect within the same deadline.
          // A second verdict may only restrict the first one.
          const initial = decisions?.[0];
          if (fileWriteTargets && !batch && initial && initial.reason !== "denied") {
            const authority = history.filter(entry => entry.source !== "fact");
            const scope = await complete({
              systemPrompt: writeScopePrompt,
              messages: [text({ userIntent, authority, incompleteHistory,
                action: "Create or overwrite files on disk", fileWriteTargets })],
              ...(capabilities.supportsJsonSchema ? { outputSchema: { name: "permission_review", schema: verdict, strict: true } } : {}),
            });
            const check = parse(scope, 1)?.[0];
            if (!check) return records("invalid");
            if (check.reason !== "approved") return [{ ...records(check.reason)[0]!, ...check }];
          }
          if (initial?.reason === "approved" && !batch) {
            // An approval cannot be reused for a different script or a create
            // that became an overwrite while the model was responding.
            for (const { call, evidence } of checked) {
              const current = await waitForResponse(inspect(request, call, paths, signal), signal);
              if (!isDeepStrictEqual(current, evidence)) return records("uncertain");
            }
            if (!isDeepStrictEqual(buildReviewInput(request)?.action, actions[0]?.action)) return records("uncertain");
          }
          return records("invalid").map((r, i) => ({ ...r, ...decisions?.[i] }));
        }
        // Some OpenAI-compatible endpoints use stop for native function calls.
        // Accept this only for inspection, never as a final tool verdict.
        if (!investigate || !["tool_call", "stop"].includes(response.finishReason)
          || calls.length !== output.length || inspections + calls.length > 4) return records("invalid");
        if (!inspections) signal = AbortSignal.any([cancel, AbortSignal.timeout(
          Math.max(0, (options.investigationMs ?? 8000) - (Date.now() - first.started)))]);
        const observations = [];
        for (const call of calls) {
          if (call.type !== "tool_call" || !tools?.some(t => t.name === call.name)) return records("invalid");
          inspections++;
          const evidence = await waitForResponse(inspect(request, call, paths, signal), signal);
          if (!evidence || ("truncated" in evidence && evidence.truncated)) return records("uncertain");
          if ("path" in evidence && evidence.path && required.get(evidence.path) === call.name) required.delete(evidence.path);
          checked.push({ call, evidence });
          observations.push({ name: call.name, input: call.input, evidence });
        }
        messages.push(text({ source: "untrusted_observations", observations, remainingChecks: Object.fromEntries(required) }));
      }
      return records("invalid");
    } catch {
      return records(signal.aborted && !cancel.aborted ? "timeout" : "unavailable");
    }
  }, timeout);
  return async (scope, signal) => {
    const { request } = scope;
    const key = actionKey(request.toolName, request.input);
    const denial = request.history?.refused(key);
    if (denial) return { reason: "denied", explanation: denial, durationMs: 0 };
    const input = buildReviewInput(request);
    if (!input) return { reason: "manual", durationMs: 0 };
    const result = await schedule(scope, input, signal);
    if (!scope.signal?.aborted && !signal?.aborted) {
      request.history?.finish(key, result.reason === "denied" ? result.explanation || "Outside the authorized task." : undefined);
    }
    return result;
  };
}
