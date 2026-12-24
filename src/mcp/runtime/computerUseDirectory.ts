import type { CanonicalMessage, CanonicalToolSchema } from "../../model/index.js";
import type { PilotDeckToolDefinition, PilotDeckToolInputSchema } from "../../tool/index.js";
import { COMPUTER_USE_DIRECTORY } from "../../model/protocol/toolLoading.js";

const prefix = "mcp__pilotdeck-computer-use__";
const directories = new WeakSet<PilotDeckToolDefinition>();

export function isComputerUseAction(tool: PilotDeckToolDefinition): boolean {
  return tool.kind === "mcp" && tool.name.startsWith(prefix);
}

function schema(actions: string[]): PilotDeckToolInputSchema {
  return {
    type: "object",
    properties: {
      tools: {
        type: "array", minItems: 1, uniqueItems: true,
        description: "Select the exact action names needed together for the next steps.",
        items: { type: "string", enum: actions.sort() },
      },
    },
    required: ["tools"],
    additionalProperties: false,
  };
}

function selection(input: unknown): string[] {
  const tools = (input as { tools?: unknown } | null)?.tools;
  return Array.isArray(tools) && tools.every(name => typeof name === "string") ? tools : [];
}

/** Discovery only. Each actual action still runs through the original MCP definition. */
export function createComputerUseDirectory(tools: PilotDeckToolDefinition[]): PilotDeckToolDefinition {
  const actions = new Map(tools.map(tool => [tool.name.slice(prefix.length), tool]));
  const directory: PilotDeckToolDefinition = {
    name: COMPUTER_USE_DIRECTORY,
    kind: "mcp",
    description: "Load computer controls for the host desktop, screen, cursor, apps, windows, keyboard, clipboard, recording and browser. Before interacting with the GUI, load the needed actions here. Then call the returned tools directly. This only loads definitions and performs no actions.",
    inputSchema: schema([...actions.keys()]),
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    async validateInput(input, context) {
      const requested = selection(input);
      if (!requested.length || requested.some(name => !actions.has(name)
        || (context.runMode === "ask" && !actions.get(name)?.isReadOnly({})))) {
        return { ok: false, issues: [{ path: "tools", code: "invalid_enum", message: "Select one or more available computer actions." }] };
      }
      return { ok: true, input };
    },
    async execute(input) {
      const names = [...new Set(selection(input))].map(name => prefix + name);
      return { content: [{ type: "text", text: `Loaded: ${names.join(", ")}. Call these tools directly.` }] };
    },
  };
  directories.add(directory);
  return directory;
}

/** Project only this request's visible contracts. Replay paired successful selections
 * instead of storing mutable per-session state across retries, forks and reloads. */
export function projectComputerUse(
  definitions: PilotDeckToolDefinition[],
  messages: CanonicalMessage[],
  toSchema: (tool: PilotDeckToolDefinition) => CanonicalToolSchema,
): CanonicalToolSchema[] {
  const directory = definitions.find(tool => directories.has(tool));
  // A child with only explicitly allowlisted actions still receives those actions directly.
  if (!directory) return definitions.map(toSchema);
  const available = new Map(definitions.filter(isComputerUseAction).map(tool => [tool.name.slice(prefix.length), tool]));
  const base = definitions.filter(tool => !isComputerUseAction(tool) && (tool !== directory || available.size > 0))
    .map(tool => tool === directory
      ? { ...toSchema(tool), inputSchema: schema([...available.keys()]), isToolDirectory: true }
      : toSchema(tool));
  const pending = new Map<string, string[]>();
  for (const message of messages) {
    for (const block of message.content) {
      if (message.role === "assistant" && block.type === "tool_call" && block.name === directory.name) {
        pending.set(block.id, selection(block.input));
      }
      if (message.role !== "user" || (block.type !== "tool_result" && block.type !== "tool_result_reference")) continue;
      const selected = pending.get(block.toolCallId);
      pending.delete(block.toolCallId);
      if (!selected || block.isError) continue;
      for (const name of selected) {
        const tool = available.get(name);
        if (!tool) continue;
        base.push({ ...toSchema(tool), loadedBy: block.toolCallId });
        available.delete(name);
      }
    }
  }
  return base;
}
