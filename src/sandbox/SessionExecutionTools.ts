import type { SessionExecutionHandle } from "./SessionExecutionProvider.js";
import type { ToolRegistry } from "../tool/registry/ToolRegistry.js";
import { createReadFileTool } from "../tool/builtin/readFile.js";
import { createWriteFileTool } from "../tool/builtin/writeFile.js";
import { createEditFileTool } from "../tool/builtin/editFile.js";
import { createEditNotebookTool } from "../tool/builtin/editNotebook.js";
import { createGlobTool } from "../tool/builtin/glob.js";
import { createGrepTool } from "../tool/builtin/grep.js";
import { createBashTool } from "../tool/builtin/bash.js";
import { createExecuteCodeTool } from "../tool/builtin/executeCode.js";
import type { PilotDeckToolDefinition } from "../tool/protocol/types.js";

/** Host tools are opt-in: filesystem/process tools always use the session world. */
export function createSessionExecutionTools(
  source: ToolRegistry,
  handle: SessionExecutionHandle,
  hostTools: readonly string[] = [],
  sessionTools: readonly string[] = [],
): ToolRegistry {
  const { fs, subprocess } = handle.world;
  const registry = source.clone();
  const allowed = handle.toolPolicy?.allow;
  const denied = handle.toolPolicy?.deny ?? [];
  const permits = (tool: PilotDeckToolDefinition) => {
    const names = [tool.name, ...tool.aliases ?? []];
    return !names.some(name => denied.includes(name))
      && (!allowed || names.some(name => allowed.includes(name)));
  };
  const replacements: PilotDeckToolDefinition[] = [
    createReadFileTool({ fs }),
    createWriteFileTool({ fs, subprocess, cwd: handle.hostWorkspaceRoot }),
    createEditFileTool({ fs, subprocess, cwd: handle.hostWorkspaceRoot }),
    createEditNotebookTool({ fs }),
    createGlobTool({ fs, subprocess }),
    createGrepTool({ fs, subprocess }),
    createBashTool({ runner: { run: (command, request) => subprocess.execute({ ...request, command }) } }),
    createExecuteCodeTool({
      executionWorkspace: handle.world.executionWorkspace,
      executionTransport: handle.world.executionTransport,
      codeRuntime: handle.world.codeRuntime,
      allowedTools: source.list().filter(tool => permits(tool)
        && (["read_file", "write_file", "edit_file", "edit_notebook", "glob", "grep", "bash", "execute_code",
          "get_current_time", "todo_write", "structured_output", "ask_user_question", ...hostTools].includes(tool.name)))
        .map(tool => tool.name),
    }),
  ];
  const remoteNames = new Set(replacements.map(tool => tool.name));
  const safeHostTools = new Set(["get_current_time", "todo_write", "structured_output", "ask_user_question", ...hostTools, ...sessionTools]);
  for (const tool of registry.list()) {
    if (!permits(tool) || (!remoteNames.has(tool.name) && !safeHostTools.has(tool.name))) registry.unregister(tool.name);
  }
  for (const tool of replacements) {
    if (registry.has(tool.name)) registry.replace(tool);
  }
  return registry;
}
