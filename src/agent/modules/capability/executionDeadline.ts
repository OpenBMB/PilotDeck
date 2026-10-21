import type { PilotDeckToolRuntimeContext } from "../../../tool/index.js";
import { DEFAULT_SUBAGENT_TIMEOUT_MS } from "../../../tool/protocol/subagentTimeout.js";
import type { AgentExecutionContext } from "../protocol.js";
import { earliestSubagentDeadline } from "../../sub/SubagentDeadline.js";

/**
 * Narrows the full-fork child budget to the remaining operation lifetime.
 *
 * The operation deadline belongs to the caller's execution contract, while
 * `subagentTimeoutMs` is the runtime value consumed by the agent tool. The
 * adapter derives a context without changing the scheduler or tool owners.
 */
export function withOperationDeadlineBudget(
  context: PilotDeckToolRuntimeContext,
  execution: AgentExecutionContext,
): PilotDeckToolRuntimeContext {
  const operationDeadline = earliestSubagentDeadline(context.operationDeadline, execution.operationDeadline);
  if (operationDeadline === undefined) return context;
  const deadlineAt = Date.parse(operationDeadline);

  const now = context.now?.().getTime() ?? Date.now();
  if (!Number.isFinite(now)) return context;

  const configuredTimeout = context.subagentTimeoutMs;
  if (configuredTimeout !== undefined && !Number.isFinite(configuredTimeout)) return context;

  const remainingMs = Math.max(0, deadlineAt - now);
  const effectiveTimeout = Math.min(
    configuredTimeout ?? DEFAULT_SUBAGENT_TIMEOUT_MS,
    remainingMs,
  );
  return { ...context, operationDeadline,
    ...(configuredTimeout === undefined && effectiveTimeout === DEFAULT_SUBAGENT_TIMEOUT_MS
      ? {} : { subagentTimeoutMs: effectiveTimeout }),
  };
}
