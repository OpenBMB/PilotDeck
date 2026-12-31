import { fileURLToPath } from "node:url";
import { NodeShellCommandRunner, createShellOutputDecoder } from "../../../src/tool/builtin/bash/commandRunner.js";
import { createBashTool } from "../../../src/tool/builtin/bash.js";
import { ToolRuntime } from "../../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";
import { PermissionRuntime } from "../../../src/permission/index.js";
import type { PilotDeckToolProgressEvent } from "../../../src/tool/protocol/types.js";

const registry = new ToolRegistry();
registry.register(createBashTool({
  // Use the host's real shell and pipes with the Windows output decoder.
  runner: new NodeShellCommandRunner(undefined, () => createShellOutputDecoder("win32")),
}));
const runtime = new ToolRuntime(registry, new PermissionRuntime());
const progress: PilotDeckToolProgressEvent[] = [];
const fixture = fileURLToPath(new URL("./legacy-chinese-output.cjs", import.meta.url));
const node = process.execPath.replaceAll("\\", "/");
const command = `"${node}" "${fixture.replaceAll("\\", "/")}" ${process.argv[2] === "ambiguous" ? "ambiguous" : "trace"}`;
const result = await runtime.execute({ id: "encoding-call", name: "bash", input: { command } }, {
  sessionId: "encoding-session",
  turnId: "encoding-turn",
  cwd: process.cwd(),
  permissionMode: "bypassPermissions",
  permissionContext: {
    mode: "bypassPermissions", cwd: process.cwd(), additionalWorkingDirectories: [],
    canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] },
  },
  progress: event => progress.push(event),
});
process.stdout.write(JSON.stringify({ result, progress }));
