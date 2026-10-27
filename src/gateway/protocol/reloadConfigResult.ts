import type { ReloadConfigResult } from "./types.js";

const RELOAD_CONFIG_REASONS = new Set(["unsupported", "unchanged"]);

export function parseReloadConfigResult(value: unknown): ReloadConfigResult {
  if (!isRecord(value)) {
    throw new Error("Invalid reload_config response: result must be an object.");
  }

  if (typeof value.reloaded !== "boolean") {
    throw new Error("Invalid reload_config response: reloaded must be a boolean.");
  }

  const result: ReloadConfigResult = { reloaded: value.reloaded };

  if (value.changedPaths !== undefined) {
    if (!Array.isArray(value.changedPaths) || value.changedPaths.some((entry) => typeof entry !== "string")) {
      throw new Error("Invalid reload_config response: changedPaths must be an array of strings.");
    }
    result.changedPaths = value.changedPaths;
  }

  if (value.reason !== undefined) {
    if (typeof value.reason !== "string" || !RELOAD_CONFIG_REASONS.has(value.reason)) {
      throw new Error("Invalid reload_config response: reason must be \"unsupported\" or \"unchanged\".");
    }
    result.reason = value.reason as ReloadConfigResult["reason"];
  }

  if (value.activation !== undefined) {
    const activation = value.activation;
    if (!isRecord(activation)
      || !["published", "deferred", "restart-required", "unchanged"].includes(String(activation.status))
      || typeof activation.restartRequired !== "boolean") {
      throw new Error("Invalid reload_config response: invalid activation status.");
    }
    if (activation.deferredUntil !== undefined
      && activation.deferredUntil !== "next-turn" && activation.deferredUntil !== "next-runtime") {
      throw new Error("Invalid reload_config response: invalid activation deferredUntil.");
    }
    if (activation.generations !== undefined && (!Array.isArray(activation.generations)
      || activation.generations.some(entry => !isRecord(entry) || typeof entry.projectKey !== "string"
        || typeof entry.generationId !== "string" || !entry.generationId))) {
      throw new Error("Invalid reload_config response: invalid activation generations.");
    }
    result.activation = {
      status: activation.status as NonNullable<ReloadConfigResult["activation"]>["status"],
      restartRequired: activation.restartRequired,
      ...(activation.generations === undefined ? {} : {
        generations: (activation.generations as { projectKey: string; generationId: string }[])
          .map(({ projectKey, generationId }) => ({ projectKey, generationId })),
      }),
      ...(activation.deferredUntil === undefined ? {} : { deferredUntil: activation.deferredUntil }),
      ...(activation.extensions === undefined ? {} : { extensions: parseExtensionActivationFacts(activation.extensions) }),
    };
  }

  return result;
}

function parseExtensionActivationFacts(value: unknown): NonNullable<NonNullable<ReloadConfigResult["activation"]>["extensions"]> {
  const invalid = () => { throw new Error("Invalid reload_config response: invalid extension binding facts."); };
  const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
  const integer = (value: unknown) => Number.isInteger(value) && Number(value) >= 0;
  if (!isRecord(value) || !["observed", "unsupported"].includes(String(value.status)) || value.complete !== false
    || typeof value.reason !== "string" || !Array.isArray(value.runtimes) || !Array.isArray(value.stillBoundScopes)) return invalid();
  for (const runtime of value.runtimes) {
    if (!isRecord(runtime) || typeof runtime.projectKey !== "string" || typeof runtime.generationId !== "string"
      || !integer(runtime.configurationVersion) || !integer(runtime.pluginRevision) || !integer(runtime.retainedLeases)
      || !["active", "retired", "disposed"].includes(String(runtime.state)) || !Array.isArray(runtime.plugins)) return invalid();
    for (const plugin of runtime.plugins) {
      if (!isRecord(plugin) || typeof plugin.name !== "string" || typeof plugin.path !== "string"
        || (plugin.version !== undefined && typeof plugin.version !== "string")
        || !["builtin", "global", "project"].includes(String(plugin.source))) return invalid();
    }
  }
  for (const scope of value.stillBoundScopes) {
    if (!isRecord(scope) || !["session", "catalog"].includes(String(scope.kind)) || typeof scope.id !== "string" || typeof scope.projectKey !== "string"
      || typeof scope.generationId !== "string" || !integer(scope.configurationVersion) || !integer(scope.pluginRevision)
      || scope.replacementBoundary !== (scope.kind === "session" ? "next-session" : "next-catalog-request")
      || !isRecord(scope.contributions)) return invalid();
    const contributions = scope.contributions;
    if (!["commands", "skills", "tools", "routers", "prompts", "mcpServers"].every(key => strings(contributions[key]))) return invalid();
    if (scope.readiness !== undefined && !["preparing", "prepared", "active", "releasing"].includes(String(scope.readiness))) return invalid();
    if (scope.hooks !== undefined && (!Array.isArray(scope.hooks) || scope.hooks.some(hook => !isRecord(hook)
      || typeof hook.event !== "string" || !integer(hook.matchers) || !integer(hook.handlers)))) return invalid();
    if (scope.outputStyle !== undefined && (!isRecord(scope.outputStyle) || typeof scope.outputStyle.name !== "string"
      || !["selected", "missing"].includes(String(scope.outputStyle.status)))) return invalid();
  }
  return structuredClone(value) as ReturnType<typeof parseExtensionActivationFacts>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
