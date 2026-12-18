import { isAbsolute, relative, resolve } from "node:path";
import type { PilotDeckToolDefinition, PilotDeckToolRuntimeContext } from "../../tool/index.js";
import { buildPlanModeViolationMessage, buildPlanModeBashViolationMessage } from "../../tool/planModeConstraints.js";
import { matchPermissionRule, personalDecision, shellCoverage } from "../policy/matchPermissionRule.js";
import type {
  PermissionContext,
  PermissionDecision,
  PermissionDecisionReason,
  PermissionRequest,
  PermissionResult,
  PermissionRule,
} from "../protocol/types.js";

export class PermissionRuntime {
  async decide(
    tool: PilotDeckToolDefinition,
    input: unknown,
    context: PilotDeckToolRuntimeContext,
    toolCallId: string,
  ): Promise<PermissionDecision> {
    const permissionContext = context.permissionContext;
    const interactive = permissionContext.interactiveAccess && permissionContext.canPrompt;
    const full = interactive && permissionContext.mode === "bypassPermissions";
    // Personal preferences are dormant during interactive Full Access.
    // Keep project and policy restrictions and always run hard tool checks.
    const personal = full ? undefined : personalDecision(tool.name, input, permissionContext);
    const applicable = (rules: PermissionRule[]) => rules.filter(rule =>
      rule.source !== "user" && !(full && rule.source === "session"));
    const sessionAllowRule = full ? undefined : findMatchingRule(
      permissionContext.rules.allow.filter((rule) => rule.source === "session"),
      tool.name,
      input,
      permissionContext,
    );

    const denyRule = findMatchingRule(applicable(permissionContext.rules.deny), tool.name, input, permissionContext)
      ?? (personal?.behavior === "deny" ? personal : undefined);
    if (denyRule) {
      if (!interactive && sessionAllowRule && denyRule.source === "user") {
        return this.allowSessionRule(tool, input, context, toolCallId, sessionAllowRule);
      }
      return denyFromRule(denyRule);
    }

    const checked = interactive ? await tool.checkPermissions?.(input, context) : undefined;
    if (checked?.type === "deny" || checked?.type === "cancel") return checked;

    if (permissionContext.mode === "plan" && !tool.isReadOnly(input) && !isPlanDirectoryWrite(tool, input, permissionContext)) {
      return deny({ type: "mode", mode: "plan", message: buildPlanModeDenyMessage(tool.name, input) });
    }
    const askRule = findMatchingRule(applicable(permissionContext.rules.ask), tool.name, input, permissionContext)
      ?? (personal?.behavior === "ask" || personal?.behavior === "review" ? personal : undefined);
    if (askRule) {
      // Use the turn's mode without modifying saved or shared rules.
      const effective = askRule.behavior === "review" && permissionContext.mode !== "autoReview"
        ? { ...askRule, behavior: "ask" as const } : askRule;
      const prompt = askFromRule(tool, input, toolCallId, effective);
      return full ? prompt : finalizeAsk(prompt, permissionContext);
    }

    if (sessionAllowRule) {
      return this.allowSessionRule(tool, input, context, toolCallId, sessionAllowRule, interactive ? { checked } : undefined);
    }

    // A remembered allow suppresses normal tool prompts. Interactive hard
    // denials and explicit user confirmations have already taken precedence.
    const allowRules = full ? applicable(permissionContext.rules.allow) : permissionContext.rules.allow;
    const direct = findMatchingRule(allowRules, tool.name, input, permissionContext);
    const coverage = !direct && allowRules.length ? shellCoverage(allowRules, tool.name, input) : undefined;
    const allowRule = personal?.behavior === "allow" ? personal : direct ?? (coverage?.missing.length === 0 ? coverage.matched[0] : undefined);
    if (allowRule) {
      return allow({
        type: "rule", behavior: "allow", rule: allowRule,
        ...(coverage ? { matchedRules: coverage.matched } : {}),
        message: `Allow rule permits ${tool.name}.`,
      });
    }

    const toolPermission = interactive ? checked : await tool.checkPermissions?.(input, context);
    const toolDecision = normalizeToolPermission(toolPermission, tool, input, toolCallId, permissionContext);
    if (toolDecision) {
      if (toolDecision.type === "ask") {
        // `bypassPermissions` mode is the user's explicit "approve
        // everything" escape hatch. Tools that hardcode `ask` in
        // `checkPermissions` (web_search, web_fetch, agent dispatch,
        // mcp tools, …) would otherwise still prompt — defeating the
        // mode's whole purpose. Treat the tool's `ask` the same way
        // we'd treat a missing `checkPermissions` and fall through
        // to mode-level allow. User-configured `ask` rules already
        // short-circuited above, so they aren't affected. Tool-level
        // `deny` (safety regex etc.) is handled below and still wins.
        if (permissionContext.mode === "bypassPermissions") {
          return allow({
            type: "mode",
            mode: permissionContext.mode,
            message: `Permission mode ${permissionContext.mode} overrides ${tool.name}.checkPermissions ask.`,
          });
        }
        if (permissionContext.mode === "plan" && tool.isReadOnly(input)) {
          return allow({
            type: "mode",
            mode: "plan",
            message: `Plan mode allows read-only tool ${tool.name} despite .checkPermissions ask.`,
          });
        }
        if (permissionContext.mode === "plan" && !isPlanDirectoryWrite(tool, input, permissionContext)) {
          return deny({
            type: "mode",
            mode: "plan",
            message: buildPlanModeDenyMessage(tool.name, input),
          });
        }
        return finalizeAsk(toolDecision, permissionContext);
      }
      return toolDecision;
    }

    if (permissionContext.mode === "bypassPermissions") {
      return allow({
        type: "mode",
        mode: permissionContext.mode,
        message: `Permission mode ${permissionContext.mode} allows ${tool.name}.`,
      });
    }

    const modeDecision = decideByMode(tool, input, toolCallId, permissionContext);
    return modeDecision.type === "ask" ? finalizeAsk(modeDecision, permissionContext) : modeDecision;
  }

  private async allowSessionRule(
    tool: PilotDeckToolDefinition,
    input: unknown,
    context: PilotDeckToolRuntimeContext,
    toolCallId: string,
    rule: PermissionRule,
    preflight?: { checked?: PermissionResult },
  ): Promise<PermissionDecision> {
    const toolPermission = preflight ? preflight.checked : await tool.checkPermissions?.(input, context);
    const toolDecision = normalizeToolPermission(toolPermission, tool, input, toolCallId, context.permissionContext);
    if (toolDecision && toolDecision.type !== "ask") {
      return toolDecision;
    }
    return allow({
      type: "rule",
      behavior: "allow",
      rule,
      message: `Session allow rule permits ${tool.name}.`,
    });
  }
}

function normalizeToolPermission(
  result: PermissionResult | undefined,
  tool: PilotDeckToolDefinition,
  input: unknown,
  toolCallId: string,
  context: PermissionContext,
): PermissionDecision | undefined {
  if (!result || result.type === "passthrough") {
    return undefined;
  }

  if (result.type === "ask") {
    return {
      ...result,
      request: {
        ...result.request,
        toolCallId,
        toolName: tool.name,
      },
    };
  }

  if (result.type === "allow" || result.type === "deny" || result.type === "cancel") {
    return result;
  }

  return ask(tool, input, toolCallId, {
    type: "runtime",
    message: `Permission result for ${tool.name} was not recognized in mode ${context.mode}.`,
  });
}

function decideByMode(
  tool: PilotDeckToolDefinition,
  input: unknown,
  toolCallId: string,
  context: PermissionContext,
): PermissionDecision {
  if (context.mode === "plan") {
    if (tool.isReadOnly(input)) {
      return allow({
        type: "mode",
        mode: "plan",
        message: `Plan mode allows read-only tool ${tool.name}.`,
      });
    }

    if (isPlanDirectoryWrite(tool, input, context)) {
      return allow({
        type: "mode",
        mode: "plan",
        message: `Plan mode allows writing markdown plans under the plan directory.`,
      });
    }

    return deny({
      type: "mode",
      mode: "plan",
      message: buildPlanModeDenyMessage(tool.name, input),
    });
  }

  if (tool.isReadOnly(input)) {
    return allow({
      type: "mode",
      mode: context.mode,
      message: `Mode ${context.mode} allows read-only tool ${tool.name}.`,
    });
  }

  return ask(tool, input, toolCallId, {
    type: "mode",
    mode: context.mode,
    message: `Mode ${context.mode} requires permission for ${tool.name}.`,
  });
}

function findMatchingRule(
  rules: PermissionRule[],
  toolName: string,
  input: unknown,
  context: PermissionContext,
): PermissionRule | undefined {
  return rules.find((rule) => matchPermissionRule(rule, toolName, input, context));
}

function allow(reason: PermissionDecisionReason): PermissionDecision {
  return { type: "allow", reason };
}

function deny(reason: PermissionDecisionReason): PermissionDecision {
  return { type: "deny", reason, message: reason.message };
}

function denyFromRule(rule: PermissionRule): PermissionDecision {
  return deny({
    type: "rule",
    behavior: "deny",
    rule,
    message: `Deny rule blocks ${rule.toolName}.`,
  });
}

function askFromRule(
  tool: PilotDeckToolDefinition,
  input: unknown,
  toolCallId: string,
  rule: PermissionRule,
): PermissionDecision {
  return ask(tool, input, toolCallId, {
    type: "rule",
    behavior: rule.behavior,
    rule,
    message: `Ask rule requires confirmation for ${tool.name}.`,
  });
}

function ask(
  tool: PilotDeckToolDefinition,
  input: unknown,
  toolCallId: string,
  reason: PermissionDecisionReason,
): PermissionDecision {
  return {
    type: "ask",
    reason,
    request: createPermissionRequest(tool, input, toolCallId, reason),
  };
}

function createPermissionRequest(
  tool: PilotDeckToolDefinition,
  input: unknown,
  toolCallId: string,
  reason: PermissionDecisionReason,
): PermissionRequest {
  return {
    toolCallId,
    toolName: tool.name,
    inputSummary: summarizeInput(input),
    reason,
    options: [
      { id: "allow_once", label: "Allow once" },
      { id: "deny", label: "Deny" },
      { id: "cancel", label: "Cancel" },
    ],
  };
}

function finalizeAsk(decision: PermissionDecision, context: PermissionContext): PermissionDecision {
  if (decision.type !== "ask") {
    return decision;
  }

  if (context.mode === "bypassPermissions") {
    return {
      type: "allow",
      reason: {
        type: "mode",
        mode: "bypassPermissions",
        message: "bypassPermissions mode skips permission prompts.",
      },
    };
  }

  if (context.canPrompt === false) {
    return {
      type: "deny",
      reason: {
        type: "runtime",
        message: "Permission prompt denied because prompts are disabled for this session.",
      },
      message: "Permission prompt denied because prompts are disabled for this session.",
    };
  }

  return decision;
}

function summarizeInput(input: unknown): string {
  try {
    const json = JSON.stringify(input);
    if (!json) {
      return String(input);
    }
    return json.length > 500 ? `${json.slice(0, 500)}...` : json;
  } catch {
    return "[unserializable input]";
  }
}

/**
 * Returns true when a filesystem write tool (write_file / edit_file) targets
 * a markdown file under the current writable plan directory.
 * Resolves relative paths against the permission context cwd so `./foo.md`
 * and the absolute path both match.
 */
function isPlanDirectoryWrite(
  tool: PilotDeckToolDefinition,
  input: unknown,
  context: PermissionContext,
): boolean {
  if (tool.kind !== "filesystem" || !context.planDirectoryPath) return false;
  const record = input as Record<string, unknown> | null;
  const filePath = record?.file_path ?? record?.filePath;
  if (typeof filePath !== "string") return false;
  const absolute = resolve(context.cwd, filePath);
  if (!absolute.toLowerCase().endsWith(".md")) {
    return false;
  }
  const relativeToPlanDir = relative(context.planDirectoryPath, absolute);
  return (
    relativeToPlanDir !== ""
    && !isAbsolute(relativeToPlanDir)
    && !relativeToPlanDir.startsWith("..")
    && !relativeToPlanDir.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`)
  );
}

/**
 * Build a structured plan-mode deny message with corrective guidance.
 * For `bash`, extracts the command string to give a more precise hint.
 */
function buildPlanModeDenyMessage(toolName: string, input: unknown): string {
  if (toolName === "bash") {
    const record = input as Record<string, unknown> | null;
    const command = typeof record?.command === "string" ? record.command : "";
    return buildPlanModeBashViolationMessage(command);
  }
  return buildPlanModeViolationMessage(toolName);
}
