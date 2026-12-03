import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { McpRuntime } from "../mcp/runtime/McpRuntime.js";
import type { PilotDeckMcpServerSpec } from "../mcp/protocol/types.js";
import { LspService } from "../lsp/runtime/LspService.js";
import { createNodeStdioLspProvider, type NodeStdioLspServerConfig } from "../lsp/provider/NodeStdioLspProvider.js";
import type { SessionExecutionHandle } from "./SessionExecutionProvider.js";

/** Prepare at every connect, including reconnect, without sharing guest processes. */
export function createSessionMcpRuntime(handle: SessionExecutionHandle, specs: PilotDeckMcpServerSpec[]) {
  return new McpRuntime(specs, { clientOptions: { transportFactory(spec) {
    if (spec.transport !== "stdio") throw new Error("Sandbox MCP supports stdio only");
    let transport: StdioClientTransport | undefined;
    let closed = false;
    return {
      async start() {
        const command = await handle.prepareSubprocess!({
          executable: spec.command, args: spec.args ?? [], cwd: spec.cwd ?? handle.hostWorkspaceRoot!,
          env: spec.env ?? {},
        });
        if (closed) throw new Error("Session MCP transport closed during startup");
        transport = new StdioClientTransport({ command: command.executable, args: [...command.args],
          env: Object.fromEntries(Object.entries(command.env).filter((entry): entry is [string, string] => entry[1] !== undefined)),
          cwd: command.cwd });
        transport.onmessage = this.onmessage;
        transport.onerror = this.onerror;
        transport.onclose = this.onclose;
        await transport.start();
        if (closed) await transport.close();
      },
      async send(message) {
        if (!transport || closed) throw new Error("Session MCP transport is closed");
        await transport.send(message);
      },
      async close() { closed = true; await transport?.close(); },
      onmessage: undefined, onerror: undefined, onclose: undefined,
    };
  } } });
}

export function createSessionLspService(handle: SessionExecutionHandle, configs: Record<string, unknown>) {
  const service = new LspService();
  for (const [id, raw] of Object.entries(configs)) {
    const config = raw as NodeStdioLspServerConfig;
    if (!config || typeof config.command !== "string" || !config.extensionToLanguage) {
      throw new Error(`Invalid LSP server configuration: ${id}`);
    }
    service.registerProvider(createNodeStdioLspProvider({
      ...config, id,
      sessionExecution: {
        workspaceRoot: handle.hostWorkspaceRoot!, fs: handle.world.fs,
        prepareSubprocess: request => handle.prepareSubprocess!(request),
      },
    }));
  }
  return service;
}
