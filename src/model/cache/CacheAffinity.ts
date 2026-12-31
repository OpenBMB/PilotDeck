import { ModelConfigError } from "../protocol/errors.js";
import type { ModelProtocol, ProviderConfig } from "../protocol/canonical.js";
import { isRecord } from "../config/schema.js";

export type CacheAffinityMethod = "header" | "prompt_cache_key" | "metadata.user_id";

export type CacheAffinityConfig = {
  enabled: boolean;
  header?: string;
  models?: string[];
  /** Explicit configurations without a default method retain legacy header routing. */
  defaultMethod?: "prompt_cache_key";
  disabledModels?: string[];
  /** Method overrides by model ID. */
  methods?: Record<string, CacheAffinityMethod>;
};

function hasHeader(headers: Record<string, string>, name: string): boolean {
  return Object.keys(headers).some(key => key.toLowerCase() === name.toLowerCase());
}

/** A static routing header already supplies the provider's affinity key. */
export function defaultCacheAffinity(protocol: string, headers: Record<string, string> = {}): CacheAffinityConfig | undefined {
  if ((protocol === "openai" || protocol === "openai-responses") && !hasHeader(headers, defaultAffinityHeader)) {
    return { enabled: true, defaultMethod: "prompt_cache_key" };
  }
}
export function affinityMethodsForProtocol(protocol: string): readonly CacheAffinityMethod[] {
  switch (protocol) {
    case "openai":
    case "openai-responses": return ["prompt_cache_key", "header"];
    case "anthropic": return ["header", "metadata.user_id"];
    default: return [];
  }
}

/** A call-scoped capability. Never serialize this into a request or transcript. */
export type CacheAffinityContext = {
  mode: "session" | "inherit";
  keyFor(target: string): Promise<string | undefined>;
};

export const defaultAffinityHeader = "X-PilotDeck-Cache-Key";

// Limit custom names to routing extensions. Reject credentials, forwarding
// controls and headers that affect HTTP framing or provider authentication.
function routingHeader(name: string): boolean {
  return /^[a-z][a-z0-9_-]{0,126}$/i.test(name)
    && (/^x-[a-z0-9]/i.test(name)
      || /(?:^|[-_])(?:session|conversation|affinity|cache|thread|route|routing|sticky)(?:[-_]|$)/i.test(name))
    && !/(?:^|[-_])(?:auth|authorization|cookie|secret|token|forwarded|proxy|sec|api[-_]?key)(?:[-_]|$)/i.test(name)
    && !/^(?:cache-control|content-|access-control-|x-(?:real-ip|http-method|original-url|rewrite-url))/i.test(name);
}

export function parseCacheAffinity(
  raw: unknown, provider: string, protocol: ModelProtocol, headers: Record<string, string>,
): CacheAffinityConfig | undefined {
  if (raw === undefined) return;
  const invalid = (reason: string) => new ModelConfigError("invalid_config_value",
    `Provider ${provider} cacheAffinity ${reason}.`, { providerId: provider });
  if (!isRecord(raw) || typeof raw.enabled !== "boolean") throw invalid("requires a boolean enabled");
  if (Object.keys(raw).some(key => !["enabled", "models", "header", "methods", "defaultMethod", "disabledModels"].includes(key))) throw invalid("has an unknown option");
  const header = raw.header === undefined ? defaultAffinityHeader : raw.header;
  if (typeof header !== "string" || !routingHeader(header))
    throw invalid("requires a routing header name");
  const allowed = affinityMethodsForProtocol(protocol);
  if (raw.defaultMethod !== undefined && (raw.defaultMethod !== "prompt_cache_key" || !allowed.includes(raw.defaultMethod))) {
    throw invalid(`unsupported default method for ${protocol}`);
  }
  if (raw.disabledModels !== undefined && (!raw.defaultMethod || raw.models !== undefined)) {
    throw invalid("disabledModels requires a native default without a models list");
  }
  const modelList = (field: string) => {
    const ids = raw[field];
    if (ids === undefined) return;
    if (!Array.isArray(ids) || !ids.length
      || ids.some(model => typeof model !== "string" || !model.trim() || model.trim() !== model)) {
      throw invalid(`${field} must be a non-empty list of model IDs`);
    }
    return ids;
  };
  const models = modelList("models");
  const disabledModels = modelList("disabledModels");
  if (raw.methods !== undefined) {
    if (!isRecord(raw.methods)) throw invalid("methods must map model IDs to affinity methods");
    for (const [model, method] of Object.entries(raw.methods)) {
      if (!model.trim() || model.trim() !== model || !allowed.some(value => value === method))
        throw invalid(`methods requires a valid model ID and a supported method for ${protocol}`);
    }
  }
  if (!raw.enabled) return { enabled: false };
  if (!allowed.length) throw invalid(`does not support ${protocol}`);
  if (hasHeader(headers, header)) {
    throw invalid("header conflicts with a configured provider header");
  }
  return { enabled: true, header, models, defaultMethod: raw.defaultMethod,
    disabledModels, methods: raw.methods as CacheAffinityConfig["methods"] };
}

type AffinityPatch = { header?: [string, string]; body?: Record<string, unknown> };

/** Resolve once against the final wire model, including any provider body overrides. */
export async function resolveCacheAffinity(
  provider: ProviderConfig, body: Record<string, unknown>, context?: CacheAffinityContext, selectedModel?: string,
): Promise<AffinityPatch | undefined> {
  const config = provider.cacheAffinity ?? defaultCacheAffinity(provider.protocol, provider.headers);
  const model = body.model;
  if (!context || !config?.enabled || typeof model !== "string") return;
  if ((config.models && !config.models.includes(model)) || config.disabledModels?.includes(model)) return;
  // The UI saves native default exceptions under the selected ID, before extraBody can rename it.
  const alias = config.defaultMethod && !config.models && selectedModel !== model ? selectedModel : undefined;
  if (alias && config.disabledModels?.includes(alias)) return;
  const methodFor = (id?: string) => id && config.methods && Object.hasOwn(config.methods, id) ? config.methods[id] : undefined;
  const method = methodFor(model) ?? methodFor(alias) ?? config.defaultMethod ?? "header";
  if (!affinityMethodsForProtocol(provider.protocol).includes(method)) return;
  const header = (config.header ?? defaultAffinityHeader).toLowerCase();
  // Preserve caller-owned identity and cache fields, including explicit provider overrides.
  if (method === "prompt_cache_key" && body.prompt_cache_key !== undefined) return;
  const metadata = isRecord(body.metadata) ? body.metadata : undefined;
  if (method === "metadata.user_id" && body.metadata !== undefined
    && (!metadata || metadata.user_id !== undefined)) return;
  if (method === "header" && (!routingHeader(header) || hasHeader(provider.headers, header))) return;

  const url = new URL(provider.url);
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  const target = JSON.stringify([provider.id, provider.protocol, url.href, model]);
  const key = await context.keyFor(target);
  if (!key) return;
  switch (method) {
    case "prompt_cache_key": return { body: { prompt_cache_key: key } };
    case "metadata.user_id": return { body: { metadata: { ...metadata, user_id: key } } };
    case "header": return { header: [header, key] };
  }
}
