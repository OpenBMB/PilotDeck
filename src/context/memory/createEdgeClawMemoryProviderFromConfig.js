/**
 * Build an `EdgeClawMemoryProvider` from `PilotMemoryConfig` + project root.
 * The factory is intentionally small — it just constructs the underlying
 * `EdgeClawMemoryService` with a sensible default rootDir and forwards the
 * relevant config fields.
 *
 * Returns `undefined` when the config is missing or `enabled === false`.
 *
 * Behavior parity goals:
 *   - The provider lives at the per-project scope (one DB per project root).
 *   - When `config.rootDir` is set we pin the workspace dir there; otherwise
 *     we anchor it under the project root so memory data lives next to the
 *     code it was captured from (matches legacy default).
 *   - `apiKey` for the LLM extractor is **lazily forwarded** — the user is
 *     expected to set it through env or pilotdeck.yaml; we never default
 *     credentials to anything other than what the user supplied.
 */
import { EdgeClawMemoryService } from "edgeclaw-memory-core";
import { EdgeClawMemoryProvider } from "./EdgeClawMemoryProvider.js";
export function createEdgeClawMemoryProviderFromConfig(options) {
    const cfg = options.config;
    if (!cfg || cfg.enabled !== true)
        return undefined;
    if (cfg.provider !== "edgeclaw")
        return undefined;
    const workspaceDir = options.projectRoot;
    const rootDir = cfg.rootDir;
    const llm = resolveMemoryLlm(cfg, options.modelConfig, options.agentModel);
    const service = new EdgeClawMemoryService({
        workspaceDir,
        rootDir,
        captureStrategy: cfg.captureStrategy,
        includeAssistant: cfg.includeAssistant,
        maxMessageChars: cfg.maxMessageChars,
        heartbeatBatchSize: cfg.heartbeatBatchSize,
        defaultIndexingSettings: cfg.schedule,
        source: "pilotdeck",
        logger: options.logger,
        llm,
        runtime: options.telemetry ? { telemetry: options.telemetry } : undefined,
    });
    const provider = new EdgeClawMemoryProvider({
        service,
        source: "pilotdeck",
        now: options.now,
        telemetry: options.telemetry,
    });
    return { provider, service };
}
function resolveMemoryLlm(cfg, modelConfig, agentModel) {
    const modelRef = cfg.model || agentModel;
    if (!modelRef)
        return undefined;
    const sep = modelRef.indexOf("/");
    if (sep < 0)
        return undefined;
    const providerId = modelRef.slice(0, sep);
    const modelId = modelRef.slice(sep + 1);
    const providerEntry = modelConfig?.providers[providerId];
    const llm = {
        provider: providerId,
        model: modelId,
        baseUrl: providerEntry?.url,
        apiKey: providerEntry?.apiKey,
    };
    const apiType = cfg.apiType ?? memoryApiTypeForProtocol(providerEntry?.protocol);
    if (apiType !== undefined) {
        llm.apiType = apiType;
    }
    return llm;
}
function memoryApiTypeForProtocol(protocol) {
    if (protocol === "anthropic" || protocol === "google")
        return protocol;
    if (protocol === "openai-responses")
        return "openai-responses";
    if (protocol === "openai")
        return "openai-completions";
    return undefined;
}
