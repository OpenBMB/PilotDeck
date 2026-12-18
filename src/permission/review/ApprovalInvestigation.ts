import { constants } from "node:fs";
import { lstat, open, opendir, realpath } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import type { CanonicalToolCall, CanonicalToolSchema } from "../../model/protocol/canonical.js";
import { isReadOnlyFileRedirect, readLiteralWord } from "../../tool/builtin/bash/permissions.js";
import { parseBash } from "../../tool/builtin/bash/parser.js";
import { matchPermissionRule, personalDecision } from "../policy/matchPermissionRule.js";
import type { ReviewInput } from "./ApprovalPolicy.js";
import { protectedInspectionPath, sensitive } from "./privacy.js";

const descriptions = {
  file_stat: "Check a target's size, existence and kind.",
  read_file: "Read a short UTF-8 workspace script or manifest to check what it does.",
  glob: "List up to 24 immediate names in a target directory. Supply a directory path.",
  grep: "Find literal text in a single small source file. Supply a non-empty query.",
};

type RequiredCheck = "glob" | "read_file";

export function inspectionTools(required: ReadonlyMap<string, RequiredCheck>): CanonicalToolSchema[] {
  const name = required.values().next().value;
  if (name) return [{
    name, description: descriptions[name],
    inputSchema: { type: "object", additionalProperties: false, required: ["path"],
      properties: { path: { type: "string", enum: [...required.keys()].filter(path => required.get(path) === name) } } },
  }];
  return Object.entries(descriptions).map(([name, description]) => ({
    name, description, inputSchema: {
      type: "object", additionalProperties: false,
      properties: { path: { type: "string" }, ...(name === "grep" ? { query: { type: "string" } } : {}) },
      required: name === "grep" ? ["path", "query"] : ["path"],
    },
  }));
}

function permitted(request: ReviewInput, tool: string, path: string) {
  const ctx = request.permissions;
  if (!ctx) return true;
  const input = { file_path: path };
  return [tool, "read_file"].every(name => {
    const personal = personalDecision(name, input, ctx);
    if (personal && personal.behavior !== "allow") return false;
    return ![...ctx.rules.deny, ...ctx.rules.ask].some(rule =>
      rule.source !== "user" && matchPermissionRule(rule, name, input, ctx));
  });
}

function safeName(path: string) {
  return !protectedInspectionPath(path) && !path.split(/[\\/]/).some(part =>
    !part || part.startsWith(".") || /[:\x00-\x1f]|[ .]$/.test(part) ||
    /^(?:node_modules|con|aux|prn|nul|com\d|lpt\d)(?:\.|$)/i.test(part));
}

// Only follow literal, successful directory changes. An ambiguous location
// must never borrow evidence from a same-named file at the workspace root.
function inspectionCommands(command: string, writes: Set<string>) {
  const changesDirectory = /^(?:cd|chdir|pushd|popd|set-location|push-location|pop-location)$/i;
  const tree = parseBash(command);
  try {
    if (!tree || tree.rootNode.hasError) {
      const directory = /\b(?:cd|chdir|pushd|popd|(?:set|push|pop)-location)\b/i.test(command) ? undefined : "";
      return command.split(/[|;&\n]+/).map(part => ({
        argv: Array.from(part.matchAll(/"([^"]+)"|'([^']+)'|([^\s'"|;&<>]+)/g), m => m[1] ?? m[2] ?? m[3]!),
        directory,
      }));
    }
    // Surface redirections already identified by the Bash permission checker.
    // These are facts for the reviewer, never an independent permission decision.
    for (const redirect of tree.rootNode.descendantsOfType("file_redirect")) {
      if (!redirect || isReadOnlyFileRedirect(redirect)) continue;
      const destination = redirect.childForFieldName("destination");
      if (destination) writes.add(destination.text);
    }
    let directory: string | undefined = "";
    let previousEnd = 0;
    const parts = [];
    for (const node of tree.rootNode.descendantsOfType("command")) {
      if (!node) continue;
      if (directory && command.slice(previousEnd, node.startIndex).trim() !== "&&") directory = undefined;
      previousEnd = node.endIndex;
      const name = node.childForFieldName("name")?.text.replace(/["']/g, "") ?? "";
      if (!changesDirectory.test(name)) {
        const args = node.childrenForFieldName("argument").flatMap(arg => {
          if (!arg) return [];
          // Preserve Windows path separators and dynamic directory flags.
          if (process.platform === "win32" && arg.type === "word" && arg.text.includes("\\")) return [arg.text];
          return [readLiteralWord(arg) ?? arg.text];
        });
        parts.push({ argv: [name, ...args], directory });
        continue;
      }
      const literal = node.text.match(/^cd\s+(?:--\s+)?(?:"([^"]+)"|'([^']+)'|([^\s'"]+))$/i);
      const target = literal?.[1] ?? literal?.[2] ?? literal?.[3];
      if (!target || directory === undefined || target.startsWith("-") || /[$~*?{}[\]\x60\\]/.test(target)
        || node.parent?.type !== "list") {
        directory = undefined;
      } else {
        directory = isAbsolute(target) || !directory ? target : directory + "/" + target;
      }
    }
    return parts;
  } finally {
    tree?.delete();
  }
}

// Package managers accept a working directory independently of the shell.
// Arguments following "--" belong to the script, not the package manager.
function packageManifest(program: string, values: string[]) {
  const flag = program === "npm" ? "--prefix" : program === "pnpm" ? "--dir" : "--cwd";
  let directory = ".";
  let action: string | undefined;
  let workspaceSelection = false;
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (value === "--") break;
    // npm -w takes a package name. pnpm -w switches to the workspace root
    // without consuming the next argument, and -r may run several packages.
    if (program === "pnpm" && /^(?:-w|--workspace-root|-r|--recursive)$/.test(value ?? "")) {
      workspaceSelection = true;
    } else if (/^(?:-w|--workspace|--workspaces|-F|--filter)(?:=|$)/.test(value ?? "")) {
      workspaceSelection = true;
      if (value === "-w" || value === "--workspace" || value === "-F" || value === "--filter") i++;
    } else if (value === flag || (program === "pnpm" && value === "-C")) {
      directory = values[++i] ?? "";
    } else if (value?.startsWith(flag + "=")) {
      directory = value.slice(flag.length + 1);
    } else if (value && !value.startsWith("-")) {
      action ??= value;
      if (program !== "npm") break;
    }
  }
  if (!action || !/^(?:test|build|run|run-script|lint|start|dev|typecheck)$/.test(action)) return;
  if (workspaceSelection || !directory || /[$~*?{}[\]\x60]/.test(directory)) return null;
  return directory === "." ? "package.json" : directory.replace(/[\\/]+$/, "") + "/package.json";
}

// A model may choose what to inspect, but it cannot introduce new targets.
// Recognized local entry points require complete source evidence before allow.
export function inspectionTargets(request: ReviewInput) {
  const paths = new Set<string>();
  const required = new Map<string, RequiredCheck>();
  const writes = new Set<string>();
  let unresolved = false;
  function add(raw: string, check?: RequiredCheck) {
    if (isAbsolute(raw)) raw = relative(request.cwd, raw);
    const path = raw.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    if (check) required.set(path, check);
    if (!safeName(path)) return;
    paths.add(path);
    for (let i = path.indexOf("/"); i > 0; i = path.indexOf("/", i + 1)) paths.add(path.slice(0, i));
  }
  const args = request.input as Record<string, unknown>;
  for (const key of ["file_path", "filePath", "path", "output_path", "notebook_path"]) {
    const file = args[key];
    if (typeof file === "string") add(isAbsolute(file) ? relative(request.cwd, file) : file);
  }
  if (["bash", "terminal", "task_create"].includes(request.toolName) && typeof args.command === "string") {
    const command = args.command;
    // Existing terminals can point at a different directory or host.
    // A local file cannot satisfy a required check for their input.
    const existingTerminal = request.toolName === "terminal" && args.terminal_id;
    for (const { argv, directory } of inspectionCommands(command, writes)) {
      function target(value: string, check?: RequiredCheck) {
        if (existingTerminal || directory === undefined) {
          if (check) unresolved = true;
          return;
        }
        const file = !directory || isAbsolute(value) ? value
          : directory.replace(/\/+$/, "") + "/" + value.replace(/^\.\//, "");
        add(file, check);
      }
      // Recursive removal needs a directory listing. Do not let the reviewer
      // assume that a user's "only if empty" precondition holds.
      const [executable, ...values] = argv;
      if (!executable) continue;
      const program = executable.split(/[\\/]/).pop()!.replace(/\.exe$/i, "");
      for (const value of values) {
        if (value.startsWith("-")) continue;
        if (/[.\\/]/.test(value) || /^(rm|rmdir|ls|find|du|mv|cp)$/i.test(program)) target(value);
      }
      if (/^(?:rm|rmdir|rd|remove-item)$/i.test(program)
        && values.some(value => /^(?:-[a-z]*r[a-z]*|--recursive|\/s)$/i.test(value))) {
        for (const value of values) {
          if (!value.startsWith("-") && !/^\/[sq]$/i.test(value)) target(value, "glob");
        }
      }
      if (/^(npm|pnpm|yarn|bun)$/.test(program)) {
        const manifest = packageManifest(program, values);
        if (manifest === null) unresolved = true;
        else if (manifest) target(manifest, "read_file");
      }
      const uv = program === "uv" && values[0] === "run";
      const invocation = uv ? values.slice(1) : [program, ...values];
      const interpreter = /^(?:python[\d.]*|node|ruby|bash|sh|zsh|pwsh|powershell)$/i;
      const file = interpreter.test(invocation[0] ?? "")
        ? invocation.slice(1).find(value => !value.startsWith("-"))
        : uv ? invocation[0] : /^[.\\/]/.test(executable) ? executable : undefined;
      if (file && /\.(?:py|m?js|cjs|ts|sh|ps1|bat|cmd|rb)["']?$/i.test(file)) {
        if (file.includes("$")) unresolved = true;
        else target(file, "read_file");
      }
    }
  }
  return { paths, required, unresolved, fileWriteTargets: writes.size ? [...writes] : undefined };
}

// The reviewer has no shell, network, plugin hooks or recursive permission path.
// Inspection is limited to referenced workspace targets, including their parents.
export async function inspect(request: ReviewInput, call: CanonicalToolCall, paths: ReadonlySet<string>, signal: AbortSignal) {
  const input = call.input as { path?: unknown; query?: unknown } | null;
  const name = call.name;
  if (!Object.hasOwn(descriptions, name) || !input || typeof input.path !== "string" ||
    Object.keys(input).some(k => k !== "path" && !(name === "grep" && k === "query"))) return;
  if (process.platform !== "win32" && input.path.includes("\\")) return;
  const requested = input.path.replace(/^\.[\\/]/, "");
  if (!requested || requested.length > 400 || isAbsolute(requested) || !safeName(requested)) return;
  const path = relative(request.cwd, resolve(request.cwd, requested));
  const normalized = path.split(sep).join("/");
  if (!safeName(path) || isAbsolute(path) || !paths.has(normalized)) return;
  const root = await realpath(request.cwd);
  const target = join(root, path);
  if (!permitted(request, name, resolve(request.cwd, path))) return;
  signal.throwIfAborted();
  let cursor = root;
  for (const component of path.split(sep)) {
    cursor = join(cursor, component);
    const item = await lstat(cursor).catch(() => undefined);
    if (!item) return;
    if (item.isSymbolicLink()) return;
  }
  if (await realpath(target) !== target) return;
  const info = await lstat(target);
  if (name === "file_stat") return { size: info.size, directory: info.isDirectory() };
  if (name === "glob") {
    if (!info.isDirectory()) return;
    const names: string[] = [];
    for await (const child of await opendir(target)) {
      signal.throwIfAborted();
      if (names.length >= 24 || names.join("").length > 900) return { names, truncated: true };
      if (!safeName(child.name) || child.isSymbolicLink() || !permitted(request, name, join(target, child.name))) return;
      names.push(child.name);
    }
    return { path: normalized, names };
  }
  if (!info.isFile() || info.nlink !== 1 || info.size > 16384 || !/\.(?:py|m?js|cjs|ts|sh|ps1|bat|cmd|rb|go|rs|json|toml|ya?ml|sql)$/i.test(path)) return;
  const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.dev !== info.dev || stat.ino !== info.ino || await realpath(target) !== target) return;
    const buf = Buffer.alloc(16385);
    const read = await handle.read(buf);
    if (read.bytesRead !== info.size || read.bytesRead > 16384) return;
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, read.bytesRead));
    if (text.includes("\0") || sensitive(text)) return;
    if (name === "read_file") return { path: normalized, text: text.slice(0, 2200), truncated: text.length > 2200 };
    if (typeof input.query !== "string" || !input.query || input.query.length > 120) return;
    const query = input.query;
    const matches = text.split("\n").filter(line => line.includes(query)).join("\n");
    return { matches: matches.slice(0, 1200), excerpt: true };
  } finally { await handle.close(); }
}
