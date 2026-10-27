import { PilotDeckToolRuntimeError } from "../../tool/protocol/errors.js";
export const ALWAYS_ON_WORKSPACE_TOOL_NAME = "always_on_prepare_workspace";
export function createAlwaysOnWorkspaceTool(options) {
    return {
        name: ALWAYS_ON_WORKSPACE_TOOL_NAME,
        aliases: ["AlwaysOnPrepareWorkspace"],
        description: "Prepare an isolated workspace for the current Always-On plan execution. " +
            "Use `auto` to let the runtime pick the best strategy, or specify `git-worktree` / `snapshot-copy` explicitly.",
        kind: "session",
        requiredRuntimeCapabilities: ["always_on_run_context"],
        inputSchema: {
            type: "object",
            required: ["strategy"],
            additionalProperties: false,
            properties: {
                strategy: {
                    type: "string",
                    enum: ["git-worktree", "snapshot-copy", "auto"],
                    description: "Workspace isolation strategy.",
                },
            },
        },
        isReadOnly: () => false,
        isConcurrencySafe: () => false,
        execute: async (input, context) => {
            const ctx = options.runContexts.getWorkspace(context.sessionId);
            if (!ctx) {
                throw new PilotDeckToolRuntimeError("tool_execution_failed", `${ALWAYS_ON_WORKSPACE_TOOL_NAME} called outside of an Always-On workspace turn.`);
            }
            if (ctx.handle) {
                throw new PilotDeckToolRuntimeError("tool_execution_failed", "workspace_already_prepared: a workspace was already created for this run.");
            }
            let prepared;
            if (input.strategy === "auto") {
                prepared = await ctx.workspaceRegistry.prepare({
                    projectRoot: ctx.projectKey,
                    runId: ctx.runId,
                    planTitle: ctx.planTitle,
                });
            }
            else {
                const provider = ctx.workspaceRegistry.findById(input.strategy);
                if (!provider) {
                    throw new PilotDeckToolRuntimeError("tool_execution_failed", `workspace strategy "${input.strategy}" is not available.`);
                }
                const handle = await provider.prepare({
                    projectRoot: ctx.projectKey,
                    runId: ctx.runId,
                    planTitle: ctx.planTitle,
                });
                prepared = { handle, provider };
            }
            ctx.handle = prepared.handle;
            const data = {
                ok: true,
                strategy: prepared.handle.strategy,
                cwd: prepared.handle.cwd,
                reused: false,
            };
            return {
                content: [
                    { type: "text", text: `Workspace prepared at ${prepared.handle.cwd} (${prepared.handle.strategy}).` },
                    { type: "json", value: data },
                ],
                data,
                metadata: { runId: ctx.runId },
            };
        },
    };
}
