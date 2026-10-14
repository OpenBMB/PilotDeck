import type { LoopPluginConfig } from "./protocol.js";
export const BUILTIN_LOOP_PLUGINS = ["pilotdeck.response-integrity", "pilotdeck.output-recovery", "pilotdeck.model-recovery", "pilotdeck.large-file-repair", "pilotdeck.tool-recovery", "pilotdeck.auto-compact", "pilotdeck.model-calibration", "pilotdeck.structured-output"] as const;
export const MODEL_POLICY_PLUGIN = "pilotdeck.model-state";
export function parseLoopPluginConfig(raw: unknown): LoopPluginConfig {
  if (raw === undefined) return { preset: "minimal", plugins: [] };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("agentLoop must be an object.");
  const value = raw as Record<string, unknown>;
  if (value.preset !== undefined && value.preset !== "minimal" && value.preset !== "legacy") throw new Error("agentLoop.preset must be minimal or legacy.");
  if (value.plugins !== undefined && !Array.isArray(value.plugins)) throw new Error("agentLoop.plugins must be an array.");
  const plugins = (value.plugins as unknown[] | undefined ?? []).map(entry => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Invalid agentLoop plugin entry.");
    const item = entry as Record<string, unknown>;
    if (typeof item.id !== "string" || !item.id.trim()) throw new Error("agentLoop plugin id is required.");
    // The wire and plugin state are JSON data, never executable callbacks.
    if (item.options !== undefined) assertJson(item.options);
    return { id: item.id, ...(item.options === undefined ? {} : { options: item.options as import("./protocol.js").JsonValue }) };
  });
  const config: LoopPluginConfig = { preset: value.preset ?? "minimal", plugins } as LoopPluginConfig;
  expandedLoopPlugins(config);
  return config;
}
export function expandedLoopPlugins(config: LoopPluginConfig | undefined): NonNullable<LoopPluginConfig["plugins"]> {
  const entries = [...(config?.preset === "legacy" ? BUILTIN_LOOP_PLUGINS.map(id => ({ id })) : []), ...(config?.plugins ?? [])];
  const seen = new Set<string>();
  for (const { id } of entries) {
    if (seen.has(id)) throw new Error(`Duplicate AgentLoop plugin: ${id}`);
    seen.add(id);
  }
  return entries;
}
export function assertJson(value: unknown): void {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (Array.isArray(value)) { for (const item of value) assertJson(item); return; }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const item of Object.values(value)) assertJson(item);
    return;
  }
  throw new Error("AgentLoop plugin options/state must be JSON data.");
}

/** 宿主显式请求业务能力时装配对应策略；不改变 minimal 的隐式默认。 */
export function withLoopPlugin(config: LoopPluginConfig | undefined, id: string): LoopPluginConfig {
  const parsed = parseLoopPluginConfig(config);
  return expandedLoopPlugins(parsed).some(plugin => plugin.id === id) ? parsed : { ...parsed, plugins: [...parsed.plugins ?? [], { id }] };
}

export function parseLoopPluginState(raw: unknown): import("./protocol.js").LoopPluginState {
  if (raw === undefined) return {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Invalid AgentLoop plugin state.");
  assertJson(raw);
  for (const [id, state] of Object.entries(raw)) {
    if (!state || typeof state !== "object" || !Number.isInteger(state.version) || state.version < 1 || !("value" in state)) throw new Error(`Invalid AgentLoop plugin state for ${id}`);
  }
  return structuredClone(raw) as import("./protocol.js").LoopPluginState;
}
