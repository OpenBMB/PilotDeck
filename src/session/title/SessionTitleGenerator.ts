import { logCaughtError } from "../diagnostics/catchLog.js";
import { isModelCleanupFailure } from "../../model/streaming/cleanupErrorSource.js";
import type { ModelRuntime } from "../../model/index.js";
import type { CanonicalModelRequest } from "../../model/index.js";
import type { PilotAgentModelSelection } from "../../pilot/config/types.js";
import type { SessionTitlePort, SessionTitleInput } from "./SessionTitlePort.js";
import type { ModelInvokerPort } from "../../agent/modules/protocol.js";
import { completeAuxiliaryModelRequest, type AuxiliaryModelExecution } from "./auxiliaryModelCompletion.js";

export const SESSION_TITLE_MAX_INPUT_CHARS = 1200;
export const SESSION_TITLE_MAX_OUTPUT_CHARS = 80;
export const SESSION_TITLE_TIMEOUT_MS = 30_000;

const SESSION_TITLE_TRUNCATION_MARKER = " ... ";

const SESSION_TITLE_SYSTEM_PROMPT = `Generate a concise title (3-7 words) that captures the main topic or goal of this coding session. The title should be clear enough that the user recognizes the session in a list. For Latin-script languages, use sentence case: capitalize only the first word and proper nouns.

Language requirement (highest priority): write the title in the same natural language as the user's input. Do not translate the user's input into English. If the input contains multiple languages, use the language of the user's main request (or the most recent natural-language request), while leaving product names and code identifiers unchanged. If the user's language cannot be determined, write the title in the system language specified below.

Return JSON with a single "title" field.

Examples (the title language must still follow the user's input):
{"title": "Fix login button on mobile"}
{"title": "Add OAuth authentication"}
{"title": "修复移动端登录按钮"}
{"title": "添加 OAuth 认证"}

Bad (too vague): {"title": "Code changes"}
Bad (too long): {"title": "Investigate and fix the issue where the login button does not respond on mobile devices"}
Bad (wrong case): {"title": "Fix Login Button On Mobile"}

Do not output Markdown, code fences, explanations, analysis, thinking text, <think> tags, or extra fields.`;

export type SessionTitleGeneratorInput = SessionTitleInput & {
  text: string;
  sessionId: string;
  turnId: string;
  signal: AbortSignal;
  /** Use the model selected for this turn when it differs from the agent default. */
  model?: Pick<PilotAgentModelSelection, "provider" | "model">;
  execution?: AuxiliaryModelExecution;
};

export type SessionTitleGenerator = (input: SessionTitleGeneratorInput) => Promise<string | null>;

export type CreateSessionTitleGeneratorOptions = {
  modelRuntime: Pick<ModelRuntime, "complete">;
  agentModel: PilotAgentModelSelection;
  timeoutMs?: number;
  /** Locale used when the user's input language cannot be determined. */
  systemLanguage?: string;
  modelPort?: Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">;
};

const nativeOptions = new WeakMap<SessionTitlePort, CreateSessionTitleGeneratorOptions>();

export function createSessionTitleGenerator(
  options: CreateSessionTitleGeneratorOptions,
): SessionTitleGenerator {
  return createNativeSessionTitleProvider(options).generate;
}

/** Native provider for the current model-backed title generation policy. */
export function createNativeSessionTitleProvider(
  options: CreateSessionTitleGeneratorOptions,
): SessionTitlePort {
  const timeoutMs = options.timeoutMs ?? SESSION_TITLE_TIMEOUT_MS;
  const systemLanguage = options.systemLanguage ?? resolveSystemLanguage();
  const provider: SessionTitlePort = {
    providerId: "native-llm",
    modelProvenance: { provider: options.agentModel.provider, model: options.agentModel.model },
    generate: async ({ text, sessionId, turnId, signal, model, execution }) => {
    const prompt = normalizeSessionTitleInput(text);
    if (!prompt) {
      return null;
    }

    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combinedSignal = AbortSignal.any([signal, timeoutSignal]);
    const selectedModel = model ?? options.agentModel;

    try {
      const request: CanonicalModelRequest = {
          provider: selectedModel.provider,
          model: selectedModel.model,
          systemPrompt: `${SESSION_TITLE_SYSTEM_PROMPT}\n\nSystem language: ${systemLanguage}`,
          messages: [
            {
              role: "user",
              content: [{ type: "text", text: prompt }],
            },
          ],
          maxOutputTokens: 4096,
          metadata: {
            purpose: "session_title_generation",
            sessionId,
            turnId,
          },
        };
      const response = options.modelPort
        ? await completeAuxiliaryModelRequest({
            modelPort: options.modelPort,
            request,
            sessionId,
            turnId,
            execution,
            signal: combinedSignal,
          })
        : await options.modelRuntime.complete(request, { signal: combinedSignal });
      if (!response) return null;

      return parseGeneratedTitle(response.content);
    } catch (error) {
      const cleanupFailed = isModelCleanupFailure(error);
      logCaughtError("src/session/title/SessionTitleGenerator.ts:96 createNativeSessionTitleProvider", error, { sessionId, turnId }, { expected: combinedSignal.aborted && !cleanupFailed });
      if (combinedSignal.aborted || cleanupFailed) throw error;

      return null;
    }
    },
  };
  nativeOptions.set(provider, options);
  return provider;
}

export function bindNativeSessionTitleProvider(
  provider: SessionTitlePort,
  modelPort: Pick<ModelInvokerPort, "prepare" | "stream" | "settleInvocation">,
): SessionTitlePort {
  const options = nativeOptions.get(provider);
  return options ? createNativeSessionTitleProvider({ ...options, modelPort }) : provider;
}

/** Resolve the host locale for the rare case where an input has no detectable language. */
export function resolveSystemLanguage(env: Record<string, string | undefined> = process.env): string {
  for (const candidate of [
    env.LC_ALL,
    env.LC_MESSAGES,
    env.LANG,
    Intl.DateTimeFormat().resolvedOptions().locale,
  ]) {
    const normalized = normalizeLocale(candidate);
    if (normalized) {
      return normalized;
    }
  }
  return "en";
}

function normalizeLocale(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const locale = value.split(/[.@]/, 1)[0]?.replace(/_/g, "-");
  if (!locale || /^(?:c|posix|und)$/i.test(locale)) {
    return null;
  }
  try {
    return Intl.getCanonicalLocales(locale)[0] ?? null;
  } catch (caughtError) {
    logCaughtError("src/session/title/SessionTitleGenerator.ts:131 normalizeLocale", caughtError, {  }, { expected: true });
    return null;
  }
}

export function normalizeSessionTitleInput(text: string): string | null {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return null;
  }
  if (normalized.length <= SESSION_TITLE_MAX_INPUT_CHARS) {
    return normalized;
  }

  const availableChars = SESSION_TITLE_MAX_INPUT_CHARS - SESSION_TITLE_TRUNCATION_MARKER.length;
  const headChars = Math.floor(availableChars / 2);
  const tailChars = availableChars - headChars;
  return `${normalized.slice(0, headChars)}${SESSION_TITLE_TRUNCATION_MARKER}${normalized.slice(-tailChars)}`;
}

function parseGeneratedTitle(content: Awaited<ReturnType<ModelRuntime["complete"]>>["content"]): string | null {
  const text = content
    .filter((block) => block.type === "text")
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();
  if (!text) {
    logSessionTitleFailure("empty_content");
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFence(text));
  } catch (error) {
    logCaughtError("src/session/title/SessionTitleGenerator.ts:165 parseGeneratedTitle", error, {  });

    return null;
  }

  if (
    typeof parsed !== "object"
    || parsed === null
    || typeof (parsed as { title?: unknown }).title !== "string"
  ) {
    logSessionTitleFailure("missing_title");
    return null;
  }
  return sanitizeGeneratedTitle((parsed as { title: string }).title);
}

function stripJsonFence(text: string): string {
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text.trim());
  return (match?.[1] ?? text).trim();
}

function sanitizeGeneratedTitle(title: string): string | null {
  const normalized = title.replace(/\s+/g, " ").trim();
  if (!normalized) {
    logSessionTitleFailure("missing_title");
    return null;
  }
  return normalized.length > SESSION_TITLE_MAX_OUTPUT_CHARS
    ? normalized.slice(0, SESSION_TITLE_MAX_OUTPUT_CHARS)
    : normalized;
}

function logSessionTitleFailure(reason: string, error?: unknown): void {
  const message = error instanceof Error ? error.message : String(error ?? "");
  const suffix = message ? `: ${message.slice(0, 200)}` : "";
  console.debug(`[session-title] generation skipped (${reason})${suffix}`);
}
