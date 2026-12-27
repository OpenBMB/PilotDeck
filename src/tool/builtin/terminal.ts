import { PersistentTerminalRuntime, validateTerminalInput, type TerminalInput, type TerminalOutput } from "../../runtime/terminal/PersistentTerminalRuntime.js";
import { PilotDeckToolRuntimeError } from "../protocol/errors.js";
import type { PilotDeckToolDefinition } from "../protocol/types.js";
import { classifyBashPermission } from "./bash/permissions.js";

const DESCRIPTION = `Run an interactive program in a persistent terminal (PTY), such as SSH, a REPL, or a shell.

- To OPEN, provide command and omit terminal_id. Example: command="ssh user@example.com". The returned terminal_id identifies this exact process across calls and turns.
- To SEND INPUT, reuse terminal_id with is_input=true. command is literal input: include a trailing newline to press Enter, or send "\\u0003" for Ctrl-C. Input goes to the running program; it is not a fresh shell command.
- To READ/WAIT, reuse terminal_id with command="". Output is incremental by default; offset can replay retained output. Use nextOffset when specifying an offset. Reads do not send Enter.
- To CLOSE, reuse terminal_id with command="" and close=true. Close terminals when finished. Ended or expired terminals never reconnect automatically.
- wait_ms (default 1000, maximum 30000) bounds one observation, returning when output arrives or the program exits. Reaching this deadline leaves the process alive. A cancelled tool call terminates its terminal.
- status describes the entire foreground program. While SSH or a REPL is running, exitCode is null: output or a prompt does NOT prove a remote command succeeded. Request and inspect an explicit exit-status marker when needed.
- SSH keeps its remote shell, directory and environment. To keep LOCAL shell state, open an interactive shell explicitly (for example bash --noprofile --norc -i), then send commands as input. Separate terminals do not share shell state.
- Each terminal retains up to 256000 output characters, with up to 32000 returned per call. Continue reading while hasMore=true; truncated=true means older output was dropped. stdout and stderr are combined by the PTY. Full-screen applications are not rendered as a screen.
- Terminals are scoped to this agent session, limited to eight, and expire after 30 minutes without tool use. They close when the session is evicted/recreated or the server stops; they do not survive restart. Background output is buffered without waking the model.
- Use bash for short independent commands and task_create/task_wait for noninteractive jobs. For bounded LOCAL writes, set lifecycle="finite" at creation: the process holds a workspace checkpoint lease until exit. lifecycle="service" (default, appropriate for SSH and interactive shells) does not attribute writes to a turn or hold a workspace lease; avoid concurrent local edits/restores while it is writing.
- Every start, input and close is side-effecting and goes through permission checks. Opening a terminal does not grant blanket permission to later input. Do not send secrets as tool arguments; those arguments may be logged.`;

export function createTerminalTool(runtime: PersistentTerminalRuntime): PilotDeckToolDefinition<TerminalInput, TerminalOutput> {
  return {
    name: "terminal",
    title: "Persistent terminal",
    description: DESCRIPTION,
    kind: "shell",
    inputSchema: {
      type: "object", required: ["command"], additionalProperties: false,
      properties: {
        command: { type: "string", description: "Program to open, literal input when is_input=true, or empty string to read/close." },
        terminal_id: { type: "string", description: "Existing terminal returned by an earlier call in this session; omit to open a new one." },
        is_input: { type: "boolean", description: "Send command literally to the existing program's stdin. Include newline to press Enter." },
        close: { type: "boolean", description: "Terminate the existing terminal. Requires an empty command." },
        wait_ms: { type: "integer", minimum: 0, maximum: 30_000, description: "Maximum observation wait; does not kill the process. Default 1000." },
        offset: { type: "integer", minimum: 0, description: "Optional output cursor from nextOffset. Omit for incremental reads." },
        lifecycle: { type: "string", enum: ["service", "finite"], description: "Creation only: service (default) for SSH/REPL; finite for bounded local writes tracked until process exit." },
      },
    },
    maxResultBytes: 150_000,
    isReadOnly: input => Boolean(input.terminal_id) && input.command === "" && !input.close,
    // Serialize each caller's terminal actions; the runtime also rejects overlapping calls.
    isConcurrencySafe: () => false,
    isOpenWorld: () => true,
    validateInput: async input => {
      try { validateTerminalInput(input); return { ok: true, input }; }
      catch (error) { return { ok: false, issues: [{ path: "", code: "invalid_type", message: String(error instanceof Error ? error.message : error) }] }; }
    },
    checkPermissions: async input => {
      const permission = classifyBashPermission(input.command);
      // Even text such as 'ls' can mutate a REPL or invoke a shell alias.
      // Never infer that terminal input is read-only by parsing it as Bash.
      return permission.type === "deny" ? permission : { type: "passthrough" };
    },
    execute: async (input, context) => {
      validateTerminalInput(input);
      const permission = classifyBashPermission(input.command);
      // Retain catastrophic-command rejection even for remembered allow rules.
      if (permission.type === "deny") throw new PilotDeckToolRuntimeError("permission_denied", "Dangerous terminal command denied.");
      const env = !input.terminal_id && context.resolveCommandEnv ? await context.resolveCommandEnv() : context.env;
      let finish = !input.terminal_id && input.lifecycle === "finite"
        ? await context.fileHistory?.trackCommand?.({ background: true, signal: context.abortSignal }) : undefined;
      const onSettled = finish ? async () => { const release = finish; finish = undefined; await release?.(); } : undefined;
      let data: TerminalOutput;
      try {
        data = await runtime.execute(input, {
          sessionId: context.sessionId, cwd: context.cwd, env, signal: context.abortSignal,
          onSettled,
          onOutput: chunk => context.progress?.({
            type: "tool_progress", sessionId: context.sessionId, turnId: context.turnId,
            toolCallId: context.currentToolCallId ?? "", toolName: "terminal", message: `terminal: ${Buffer.byteLength(chunk)} bytes`,
            metadata: { stream: "stdout", chunk, byteCount: Buffer.byteLength(chunk) },
            createdAt: (context.now?.() ?? new Date()).toISOString(),
          }),
        });
      } catch (error) {
        throw new PilotDeckToolRuntimeError(context.abortSignal?.aborted ? "tool_aborted" : "tool_execution_failed", error instanceof Error ? error.message : String(error));
      }
      const hint = data.status === "running"
        ? "Program is still running. Reuse terminal_id to read output or send input; do not reopen it."
        : "Terminal has ended. Input will be rejected; open a new terminal explicitly if needed.";
      return {
        content: [{ type: "text", text: `terminal_id=${data.terminal_id} status=${data.status} exitCode=${data.exitCode ?? "null"} nextOffset=${data.nextOffset} hasMore=${data.hasMore} truncated=${data.truncated}\n${hint}${data.closeReason ? `\nClosed: ${data.closeReason}` : ""}\n${data.output || "(No new output.)"}` }],
        data,
      };
    },
  };
}
