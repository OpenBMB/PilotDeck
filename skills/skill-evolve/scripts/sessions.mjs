#!/usr/bin/env node

// Read PilotDeck's on-disk sessions without importing runtime code.
//   node sessions.mjs list [--all] [--query text] [--limit n]
//   node sessions.mjs read <sessionId> [--tool-chars n]

import { createReadStream, existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";

const DEFAULT_LIMIT = 20;
const DEFAULT_TOOL_CHARS = 2000;

function pilotHome() {
  const value = process.env.PILOT_HOME || "~/.pilotdeck";
  if (value === "~") return homedir();
  return value.startsWith("~/") ? resolve(homedir(), value.slice(2)) : resolve(value);
}

function samePath(left, right) {
  const canonical = (value) => {
    try {
      return realpathSync(value);
    } catch {
      return resolve(value);
    }
  };
  const a = canonical(left);
  const b = canonical(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function projects(home) {
  const root = join(home, "projects");
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const directory = join(root, entry.name);
      let cwd;
      try {
        cwd = readFileSync(join(directory, ".cwd"), "utf8").trim();
      } catch {
        cwd = undefined;
      }
      return { id: entry.name, cwd, chats: join(directory, "chats") };
    });
}

function files(project) {
  if (!existsSync(project.chats)) return [];
  return readdirSync(project.chats, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .filter((entry) => !entry.name.startsWith("always-on-"))
    .map((entry) => ({
      id: basename(entry.name, ".jsonl"),
      path: join(project.chats, entry.name),
      project,
      modified: statSync(join(project.chats, entry.name)).mtimeMs,
    }));
}

function codexRoot() {
  return resolve(process.env.CODEX_SESSIONS_ROOT || join(homedir(), ".codex", "sessions"));
}

function walkJsonl(root) {
  if (!existsSync(root)) return [];
  const result = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && entry.name.endsWith(".jsonl")) result.push(file);
    }
  };
  visit(root);
  return result;
}

function codexFile(file) {
  const entries = readLines(file);
  const meta = entries.find((entry) => entry.type === "session_meta")?.payload || {};
  const sessionId = meta.session_id || meta.id || basename(file, ".jsonl");
  return {
    id: sessionId,
    path: file,
    source: "codex",
    project: { id: meta.cwd || "", cwd: meta.cwd, chats: dirname(file) },
    modified: statSync(file).mtimeMs,
  };
}

function readLines(file) {
  return readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
}

function codexFiles() {
  return walkJsonl(codexRoot()).map(codexFile);
}

function sourceFiles(source) {
  if (source === "pilotdeck") return projects(pilotHome()).flatMap(files).map((file) => ({ ...file, source: "pilotdeck" }));
  if (source === "codex") return codexFiles();
  return [...projects(pilotHome()).flatMap(files).map((file) => ({ ...file, source: "pilotdeck" })), ...codexFiles()];
}

async function entries(path) {
  const result = [];
  const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line.trim()) continue;
    try {
      result.push(JSON.parse(line));
    } catch {
      // Ignore a partially written trailing JSONL line.
    }
  }
  let visible = [];
  for (const entry of result) {
    const boundary = entry.type === "control_boundary" ? entry.boundary : undefined;
    if (boundary?.kind === "restore" && Array.isArray(boundary.visibleSequences)) {
      const allowed = new Set(boundary.visibleSequences);
      visible = result.filter((candidate) =>
        candidate.sequence < entry.sequence && allowed.has(candidate.sequence));
    }
    visible.push(entry);
  }
  return visible;
}

function messages(entry) {
  if (entry.source === "codex") {
    const payload = entry.payload || entry;
    if (entry.type === "response_item") {
      const item = payload.item || payload;
      if (item.type === "message") {
        const content = Array.isArray(item.content)
          ? item.content.map((part) => part.text || part.output_text || part.input_text || "").join("\n")
          : item.content || item.text || "";
        return [{ role: item.role, content: [{ type: "text", text: content }] }];
      }
      if (item.type === "function_call") {
        return [{ role: "assistant", content: [{ type: "tool_call", name: item.name, input: item.arguments || {} }] }];
      }
      if (item.type === "function_call_output") {
        return [{ role: "tool", content: [{ type: "tool_result", text: item.output || "" }] }];
      }
    }
    if (entry.type === "event_msg" && payload.type === "user_message") {
      return [{ role: "user", content: [{ type: "text", text: payload.message || "" }] }];
    }
    return [];
  }
  if (entry.type === "accepted_input") return entry.messages || [];
  if (["assistant_message", "tool_result_message", "durable_message"].includes(entry.type)) {
    return entry.message ? [entry.message] : [];
  }
  return [];
}

function text(message) {
  return (message.content || [])
    .filter((block) => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n")
    .trim();
}

function compact(value, limit) {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

function visiblePilotEntries(history) {
  let visible = [];
  for (const entry of history) {
    const boundary = entry.type === "control_boundary" ? entry.boundary : undefined;
    if (boundary?.kind === "restore" && Array.isArray(boundary.visibleSequences)) {
      const allowed = new Set(boundary.visibleSequences);
      visible = history.filter((candidate) =>
        candidate.sequence < entry.sequence && allowed.has(candidate.sequence));
    }
    visible.push(entry);
  }
  return visible;
}

function sessionEntries(file) {
  if (file.source === "codex") return readLines(file.path).map((entry) => ({ ...entry, source: "codex" }));
  return visiblePilotEntriesSync(file.path);
}

function visiblePilotEntriesSync(file) {
  const history = readLines(file);
  let visible = [];
  for (const entry of history) {
    const boundary = entry.type === "control_boundary" ? entry.boundary : undefined;
    if (boundary?.kind === "restore" && Array.isArray(boundary.visibleSequences)) {
      const allowed = new Set(boundary.visibleSequences);
      visible = history.filter((candidate) =>
        candidate.sequence < entry.sequence && allowed.has(candidate.sequence));
    }
    visible.push(entry);
  }
  return visible;
}

function renderBlock(block, toolChars) {
  if (block.type === "text") return block.text?.trim() ? block.text.trim() : "";
  if (block.type === "tool_call") {
    return `[tool_call] ${block.name} ${compact(JSON.stringify(block.input || {}), 300)}`;
  }
  if (block.type === "tool_result") {
    const value = (block.content || [])
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n");
    return `[tool_result] ${value.length > toolChars ? `${value.slice(0, toolChars)}\n… [truncated]` : value}`;
  }
  if (block.type === "tool_result_reference") return `[tool_result] ${block.preview || ""}\n(full output: ${block.path})`;
  if (["image", "pdf", "audio", "media_reference"].includes(block.type)) return `[${block.type}]`;
  return "";
}

function render(message, toolChars) {
  return (message.content || []).map((block) => renderBlock(block, toolChars)).filter(Boolean).join("\n");
}

async function listCommand(options) {
  const all = sourceFiles(options.source);
  const excluded = new Set(options.excludeSessions || []);
  const current = all.filter((file) =>
    !excluded.has(file.id) &&
    (options.all || (file.source === "codex" ? true : (file.project.cwd && samePath(file.project.cwd, process.cwd())))));
  const deduped = new Map();
  for (const file of current) {
    const key = `${file.source}:${file.id}`;
    if (!deduped.has(key) || deduped.get(key).modified < file.modified) deduped.set(key, file);
  }
  const selected = [];
  for (const file of deduped.values()) {
    const history = sessionEntries(file);
    const visible = history.flatMap(messages).filter((message) => !message.metadata?.synthetic && !message.metadata?.compactReplacement);
    const joined = visible.map(text).filter(Boolean).join("\n");
    if (options.query && !joined.toLowerCase().includes(options.query.toLowerCase())) continue;
    if (options.project && !(file.project.cwd || "").includes(options.project)) continue;
    const first = visible.find((message) => message.role === "user");
    selected.push({
      file,
      title: file.id,
      firstPrompt: compact(first ? text(first) : "", 80),
      modified: file.modified,
    });
  }
  selected.sort((a, b) => b.modified - a.modified);
  if (!selected.length) {
    console.log(options.query ? `No sessions contain "${options.query}".` : "No sessions found.");
    return;
  }
  selected.slice(0, options.limit).forEach((item, index) => {
    console.log(`${index + 1}. ${item.file.source} | ${item.file.id} | ${item.title} | ${item.file.project.cwd || item.file.project.id} | ${item.firstPrompt}`);
  });
}

async function readCommand(sessionId, options) {
  const wanted = sessionId.replace(/[\\/]/g, "-");
  const candidates = sourceFiles(options.source).filter((candidate) =>
    candidate.id === sessionId || candidate.id.endsWith(wanted));
  const file = candidates.sort((left, right) => right.modified - left.modified)[0];
  if (!file) {
    console.error(`Session "${sessionId}" not found.`);
    process.exitCode = 1;
    return;
  }
  const history = sessionEntries(file);
  const turns = new Map();
  for (const entry of history) {
    const rendered = entry.type === "subagent_completed"
      ? `[subagent ${entry.subagentType || "general-purpose"}] ${entry.summaryPreview || ""}`
      : messages(entry)
        .filter((message) => !message.metadata?.synthetic && !message.metadata?.compactReplacement)
        .map((message) => render(message, options.toolChars))
        .filter(Boolean)
        .join("\n");
    const turnId = entry.turnId || entry.payload?.turn_id || `ordinal-${entry.ordinal ?? turns.size}`;
    if (!rendered) continue;
    if (!turns.has(turnId)) turns.set(turnId, []);
    turns.get(turnId).push(rendered);
  }
  console.log(`# ${file.id}\nsource: ${file.source}\nsession: ${file.id}\nproject: ${file.project.cwd || file.project.id}\nturns: ${turns.size}`);
  let index = 1;
  for (const lines of turns.values()) {
    console.log(`\n## Turn ${index++}\n${lines.join("\n")}`);
  }
}

function options(argv) {
  const result = { all: false, limit: DEFAULT_LIMIT, toolChars: DEFAULT_TOOL_CHARS, source: "pilotdeck" };
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") result.all = true;
    else if (arg === "--query") result.query = argv[++index];
    else if (arg === "--limit") result.limit = Number(argv[++index]);
    else if (arg === "--tool-chars") result.toolChars = Number(argv[++index]);
    else if (arg === "--source") result.source = argv[++index];
    else if (arg === "--project") result.project = argv[++index];
    else if (arg === "--exclude-session") result.excludeSessions = (argv[++index] || "").split(",").filter(Boolean);
    else positional.push(arg);
  }
  return { result, positional };
}

const { result, positional } = options(process.argv.slice(2));
if (positional[0] === "list") await listCommand(result);
else if (positional[0] === "read" && positional[1]) await readCommand(positional[1], result);
else {
  console.error("Usage: sessions.mjs list [--all] [--source pilotdeck|codex|auto] [--project substring] [--exclude-session id[,id]] [--query text] [--limit n]");
  console.error("       sessions.mjs read <sessionId> [--source pilotdeck|codex|auto] [--tool-chars n]");
  process.exitCode = 1;
}
