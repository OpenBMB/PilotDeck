import { ModelConfigError } from "../protocol/errors.js";
import type { ModelProtocol, ProviderConfig } from "../protocol/canonical.js";
import { isRecord } from "../config/schema.js";

export type CacheAffinityConfig = {
  enabled: boolean;
  header?: string;
  models?: string[];
};

/** A call-scoped capability. Never serialize this into a request or transcript. */
export type CacheAffinityContext = {
  mode: "session" | "inherit";
  keyFor(target: string): Promise<string | undefined>;
};

const defaultHeader = "X-PilotDeck-Cache-Key";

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
  if (Object.keys(raw).some(key => !["enabled", "models", "header"].includes(key))) throw invalid("has an unknown option");
  const header = raw.header === undefined ? defaultHeader : raw.header;
  if (typeof header !== "string" || !routingHeader(header)) throw invalid("requires a routing header name");
  if (raw.models !== undefined && (!Array.isArray(raw.models) || raw.models.length === 0
    || raw.models.some(model => typeof model !== "string" || !model.trim() || model.trim() !== model))) {
    throw invalid("models must be a non-empty list of model IDs");
  }
  if (!raw.enabled) return;
  if (protocol !== "openai") throw invalid("requires the openai Chat Completions protocol");
  if (Object.keys(headers).some(name => name.toLowerCase() === header.toLowerCase())) {
    throw invalid("header conflicts with a configured provider header");
  }
  return { enabled: true, header, models: raw.models };
}

export async function resolveCacheHeader(
  provider: ProviderConfig, model: string, context?: CacheAffinityContext,
): Promise<[string, string] | undefined> {
  const config = provider.cacheAffinity;
  if (!context || !config?.enabled || provider.protocol !== "openai" || (config.models && !config.models.includes(model))) return;
  const header = (config.header ?? defaultHeader).toLowerCase();
  // Programmatic providers can bypass parseModelConfig.
  if (!routingHeader(header) || Object.keys(provider.headers).some(key => key.toLowerCase() === header)) return;
  const url = new URL(provider.url);
  url.hash = "";
  url.pathname = url.pathname.replace(/\/+$/, "");
  const target = JSON.stringify([provider.id, provider.protocol, url.href, model]);
  const key = await context.keyFor(target);
  return key ? [header, key] : undefined;
}
