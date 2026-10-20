import type { SessionExecutionProvider } from "./SessionExecutionProvider.js";

/** Existing module port, described without adding a second provider registry. */
export const SESSION_EXECUTION_MODULE_CONTRACT = Object.freeze({
  id: "pilotdeck.session-execution",
  version: 1,
  scope: "session",
  requiredMethods: Object.freeze(["probe", "createSession", "dispose"]),
  optionalMethods: Object.freeze(["forkSession", "deleteSessionStorage"]),
  replacement: "future-leases-only",
  stateOwner: "host-session-lease",
  effectOwner: "bound-provider",
});

export function validateSessionExecutionModule(provider: SessionExecutionProvider): void {
  if (!provider.id.trim() || provider.contractVersion !== 1) {
    throw new Error("Unsupported session execution module identity or version");
  }
  for (const method of SESSION_EXECUTION_MODULE_CONTRACT.requiredMethods) {
    if (typeof Reflect.get(provider, method) !== "function") {
      throw new Error(`Session execution module is missing ${method}`);
    }
  }
}
