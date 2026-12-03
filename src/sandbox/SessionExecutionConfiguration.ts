import type { SessionExecutionConfiguration, SessionIsolationPolicy } from "./SessionExecutionProvider.js";

/** Organization limits remain ceilings when a session selects a narrower profile. */
export function resolveSessionIsolationPolicy(
  organization: SessionIsolationPolicy | undefined,
  session: SessionExecutionConfiguration | undefined,
): SessionIsolationPolicy {
  if (!session) return { ...organization ?? { network: "deny" } };
  const policy = { ...session.isolation };
  if (!policy || (policy.network !== "allow" && policy.network !== "deny")) throw new Error("Invalid session isolation policy");
  if (organization?.network === "deny") policy.network = "deny";
  for (const key of ["maxMemoryBytes", "maxPids", "maxCpuSeconds", "workspaceBytes"] as const) {
    const value = policy[key];
    const ceiling = organization?.[key];
    for (const limit of [value, ceiling]) {
      if (limit !== undefined && (!Number.isSafeInteger(limit) || limit <= 0)) throw new Error(`Invalid session limit: ${key}`);
    }
    if (ceiling !== undefined) policy[key] = value === undefined ? ceiling : Math.min(ceiling, value);
  }
  return policy;
}
