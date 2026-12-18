import { createRequire } from "node:module";
import { Language, Parser, type Node, type Tree } from "web-tree-sitter";

// The bash grammar ships as WASM, so loading is async. Permission checks are
// sync, so the parser is preloaded on import and callers that must classify a
// command (ToolRuntime) await `preloadBashParser()` first. Until it is ready,
// or if loading fails, `parseBash` returns undefined and callers treat the
// command as unclassifiable (never read-only).

const require = createRequire(import.meta.url);

let parser: Parser | undefined;
let loading: Promise<void> | undefined;

export function preloadBashParser(): Promise<void> {
  loading ??= loadParser().catch((error: unknown) => {
    console.warn(
      "[pilotdeck] Failed to load the bash grammar; every shell command will require permission.",
      error,
    );
  });
  return loading;
}

async function loadParser(): Promise<void> {
  await Parser.init({
    locateFile: () => require.resolve("web-tree-sitter/tree-sitter.wasm"),
  });
  const bash = await Language.load(require.resolve("tree-sitter-bash/tree-sitter-bash.wasm"));
  const instance = new Parser();
  instance.setLanguage(bash);
  parser = instance;
}

/** Parses `command` as bash. Returns undefined when the parser is not loaded. The caller must `delete()` the tree. */
export function parseBash(command: string): Tree | undefined {
  return parser?.parse(command) ?? undefined;
}

export interface BashCommandList {
  /** Source text of every simple command, including ones nested in substitutions, subshells, and control flow. */
  commands: string[];
  /** Command names and arguments alone. Never use these to grant permission. */
  restrictionTargets: Map<string, string>;
  hasError: boolean;
  /** Only literal commands linked by ordinary list and pipeline operators. */
  simpleChain: boolean;
}

// The grammar can split a continued shell word into multiple argv nodes.
export function hasBashLineContinuation(command: string): boolean {
  return /\\\r?\n/u.test(command);
}

/**
 * Splits `command` into its simple commands, like opencode's `scanLegacy` in
 * `packages/core/src/shell/parse.ts`. Returns undefined when the parser is not loaded.
 */
export function splitBashCommands(command: string): BashCommandList | undefined {
  const tree = parseBash(command);
  if (!tree) {
    return undefined;
  }
  try {
    const commands: string[] = [];
    const restrictionTargets = new Map<string, string>();
    for (const node of tree.rootNode.descendantsOfType("command")) {
      if (!node) continue;
      const source = bashCommandSource(node);
      commands.push(source);
      // Environment assignments and redirects are not part of the command
      // name or arguments. Keep quoting and whitespace inside each argument.
      const name = node.childForFieldName("name");
      if (!name) continue;
      const args = node.childrenForFieldName("argument").flatMap(arg => arg ? [arg.text] : []);
      const target = [name.text, ...args].join(" ");
      if (target !== source) restrictionTargets.set(source, target);
    }
    // Redirections can execute without a simple command, or apply to a whole
    // compound statement. Those effects must also be covered by allow rules.
    for (const node of tree.rootNode.descendantsOfType("redirected_statement")) {
      if (node && node.childForFieldName("body")?.type !== "command") {
        commands.push(node.text.trim());
      }
    }
    // A redirect-only substitution, such as $(> file), has no command or
    // redirected_statement wrapper in this grammar.
    for (const node of tree.rootNode.descendantsOfType([
      "file_redirect", "heredoc_redirect", "herestring_redirect",
    ])) {
      if (node && node.parent?.type !== "command" && node.parent?.type !== "redirected_statement") {
        commands.push(node.text.trim());
      }
    }
    const simpleChain = isSimpleChain(tree.rootNode);
    return { commands, restrictionTargets, hasError: tree.rootNode.hasError, simpleChain };
  } finally {
    tree.delete();
  }
}

function isSimpleChain(root: Node): boolean {
  const pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    switch (node.type) {
      case "program": case "list": case "pipeline": case "command": case "command_name":
      case "string": case "concatenation":
        for (const child of node.namedChildren) if (child) pending.push(child);
        break;
      case "string_content": case "raw_string": case "word": case "number": break;
      default: return false;
    }
  }
  return true;
}

/** A command's text including its redirections. */
export function bashCommandSource(node: Node): string {
  return (node.parent?.type === "redirected_statement" ? node.parent.text : node.text).trim();
}

void preloadBashParser();
