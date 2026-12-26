import type { CanonicalMessage, CanonicalToolSchema } from "../../model/index.js";
import type { PilotDeckToolDefinition, PilotDeckToolInputSchema } from "../../tool/index.js";
import { COMPUTER_USE_DIRECTORY, COMPUTER_USE_PREFIX as prefix, computerUseActions, directoryResults } from "../../model/protocol/toolLoading.js";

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
      const requested = computerUseActions(input);
      if (!requested.length || requested.some(name => !actions.has(name)
        || (context.runMode === "ask" && !actions.get(name)?.isReadOnly({})))) {
        return { ok: false, issues: [{ path: "tools", code: "invalid_enum", message: "Select one or more available computer actions." }] };
      }
      return { ok: true, input };
    },
    async execute(input) {
      const names = [...new Set(computerUseActions(input))].map(name => prefix + name);
      return { data: { loadedTools: names },
        content: [{ type: "text", text: `Loaded: ${names.join(", ")}. Call these tools directly.` }] };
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
  const available = new Map(definitions.filter(isComputerUseAction).map(tool => [tool.name, tool]));
  const base = definitions.filter(tool => !isComputerUseAction(tool) && (tool !== directory || available.size > 0))
    .map(tool => tool === directory
      ? { ...toSchema(tool), inputSchema: schema([...available.keys()].map(name => name.slice(prefix.length))), isToolDirectory: true }
      : toSchema(tool));
  for (const { result, names } of directoryResults(messages)) {
    for (const name of names) {
      const tool = available.get(name);
      if (!tool) continue;
      base.push({ ...toSchema(tool), loadedBy: result.toolCallId });
      available.delete(name);
    }
  }
  return base;
}
