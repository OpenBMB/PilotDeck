#!/usr/bin/env node

// Read PilotDeck and Codex on-disk sessions without importing runtime code.
//   node sessions.mjs list [--all] [--source pilotdeck|codex|auto] [--query text] [--limit n]
//   node sessions.mjs read <sessionId> [--source pilotdeck|codex|auto] [--tool-chars n] [--turns start-end] [--chunk-size n --chunk k]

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

function canonical(value) {
  try {
    return realpathSync(value);
  } catch {
    return resolve(value);
  }
}

function samePath(left, right) {
  const a = canonical(left);
  const b = canonical(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function pilotRoots() {
  const candidates = [pilotHome(), resolve(process.cwd(), ".pilotdeck")];
  const seen = new Set();
  const roots = [];
  for (const root of candidates) {
    const key = process.platform === "win32" ? canonical(root).toLowerCase() : canonical(root);
    if (seen.has(key)) continue;
    seen.add(key);
    if (existsSync(root)) roots.push(root);
  }
  return roots;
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
  const base = basename(file, ".jsonl");
  const metaId = meta.session_id || meta.id;
  const forkSuffix = metaId && base.includes(`${metaId}_`) ? base.slice(base.indexOf(`${metaId}_`) + metaId.length) : "";
  const sessionId = metaId ? `${metaId}${forkSuffix}` : base;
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

function pilotFiles() {
  return pilotRoots().flatMap((home) => projects(home).flatMap(files)).map((file) => ({ ...file, source: "pilotdeck" }));
}

function sourceFiles(source) {
  if (source === "pilotdeck") return pilotFiles();
  if (source === "codex") return codexFiles();
  return [...pilotFiles(), ...codexFiles()];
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
    const value = typeof block.text === "string"
      ? block.text
      : (block.content || [])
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

function isSelfEvolutionSession(file, visible) {
  const envSelfIds = [
    process.env.PILOTDECK_SESSION_ID,
    process.env.PILOTDECK_SESSION_KEY,
    process.env.PILOT_SESSION_ID,
  ].filter(Boolean);
  if (envSelfIds.some((id) => file.id === id || file.id.endsWith(id.replace(/[\\/]/g, "-")))) {
    return true;
  }
  if (/^skill-evolve(?:[-_/]|$)/i.test(file.id)) return true;
  for (const message of visible) {
    if (message.role === "user") {
      const userText = text(message);
      if (/^\s*\/skill-evolve\b|<command-name>\s*\/?skill-evolve\s*<\/command-name>/i.test(userText)) {
        return true;
      }
    }
    for (const block of message.content || []) {
      if (block.type !== "tool_call" && block.type !== "tool_use") continue;
      const rawInput = block.input ?? block.arguments ?? {};
      const inputStr = typeof rawInput === "string" ? rawInput : JSON.stringify(rawInput);
      if (block.name === "read_skill" && /"(?:skillName|name|slug)"\s*:\s*"skill-evolve"/i.test(inputStr)) {
        return true;
      }
      if (/\.pilotdeck\/skill-evolve\/[^/"'\s]+\/run\.md/i.test(inputStr)) {
        return true;
      }
      if (/skills\/skill-evolve\/scripts\/sessions\.mjs\b/i.test(inputStr)) {
        return true;
      }
    }
  }
  return false;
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
    if (!options.includeSelfEvolve && isSelfEvolutionSession(file, visible)) continue;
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

function parseTurnRange(raw) {
  if (!raw) return null;
  const match = String(raw).match(/^(\d+)(?:-(\d+))?$/);
  if (!match) return null;
  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) : start;
  return { start, end: Math.max(start, end) };
}

function resolveTurnRange(totalTurns, options) {
  const explicit = parseTurnRange(options.turns);
  if (explicit) return explicit;
  if (Number.isFinite(options.chunkSize) && options.chunkSize > 0) {
    const chunk = Number.isFinite(options.chunk) && options.chunk > 0 ? options.chunk : 1;
    const start = (chunk - 1) * options.chunkSize + 1;
    const end = Math.min(totalTurns, start + options.chunkSize - 1);
    return { start, end, chunk, totalChunks: Math.max(1, Math.ceil(totalTurns / options.chunkSize)) };
  }
  return null;
}

function parseScopedSessionId(raw) {
  const value = String(raw || "").trim();
  const parts = value.split(":").filter(Boolean);
  const projectPart = parts.find((part) => part.startsWith("project="));
  const projectHint = projectPart ? projectPart.slice("project=".length) : null;
  const tail = parts.length > 1 ? parts[parts.length - 1] : null;
  return { raw: value, normalized: value.replace(/[\\/]/g, "-"), projectHint, tail };
}

function matchSessionScore(candidate, parsed) {
  const id = candidate.id;
  let score = 0;
  if (id === parsed.raw || id === parsed.normalized) score = 100;
  else if (parsed.tail && id === parsed.tail) score = 90;
  else if (id.endsWith(parsed.normalized)) score = 80;
  else if (parsed.tail && id.endsWith(parsed.tail)) score = 70;
  else if (id.length >= 8 && parsed.normalized.endsWith(id)) score = 60;
  if (!score) return 0;
  if (parsed.projectHint) {
    const projId = candidate.project?.id || "";
    const projCwd = (candidate.project?.cwd || "").replace(/[\\/]/g, "-");
    if (projId === parsed.projectHint || projCwd === parsed.projectHint || projId.includes(parsed.projectHint)) {
      score += 10;
    }
  }
  return score;
}

async function readCommand(sessionId, options) {
  const parsed = parseScopedSessionId(sessionId);
  const candidates = sourceFiles(options.source)
    .map((candidate) => ({ candidate, score: matchSessionScore(candidate, parsed) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || right.candidate.modified - left.candidate.modified);
  const file = candidates[0]?.candidate;
  if (!file) {
    const searched = options.source === "codex"
      ? [codexRoot()]
      : [...pilotRoots(), ...(options.source === "auto" ? [codexRoot()] : [])];
    console.error(`Session "${sessionId}" not found (searched: ${searched.join(", ") || "none"}).`);
    process.exitCode = 1;
    return;
  }
  const history = sessionEntries(file);
  const turns = new Map();
  let currentTurnKey = null;
  let anonymousTurnCount = 0;
  for (const entry of history) {
    const entryMessages = entry.type === "subagent_completed"
      ? []
      : messages(entry).filter((message) => !message.metadata?.synthetic && !message.metadata?.compactReplacement);
    const rendered = entry.type === "subagent_completed"
      ? `[subagent ${entry.subagentType || "general-purpose"}] ${entry.summaryPreview || ""}`
      : entryMessages
        .map((message) => render(message, options.toolChars))
        .filter(Boolean)
        .join("\n");
    if (!rendered) continue;
    const explicitTurnId = entry.turnId || entry.payload?.turn_id;
    let turnKey = explicitTurnId;
    if (!turnKey) {
      const startsUserTurn = entryMessages.some((message) => message.role === "user");
      if (startsUserTurn || !currentTurnKey) {
        anonymousTurnCount += 1;
        currentTurnKey = `turn-${anonymousTurnCount}`;
      }
      turnKey = currentTurnKey;
    } else {
      currentTurnKey = turnKey;
    }
    if (!turns.has(turnKey)) turns.set(turnKey, []);
    turns.get(turnKey).push(rendered);
  }
  const totalTurns = turns.size;
  const range = resolveTurnRange(totalTurns, options);
  const header = [
    `# ${file.id}`,
    `source: ${file.source}`,
    `session: ${file.id}`,
    `project: ${file.project.cwd || file.project.id}`,
    `turns: ${totalTurns}`,
  ];
  if (range) {
    header.push(`showing_turns: ${range.start}-${Math.min(range.end, totalTurns)}`);
    if (range.totalChunks) header.push(`chunk: ${range.chunk}/${range.totalChunks}`);
  }
  console.log(header.join("\n"));
  let index = 1;
  for (const lines of turns.values()) {
    const current = index++;
    if (range && (current < range.start || current > range.end)) continue;
    console.log(`\n## Turn ${current}\n${lines.join("\n")}`);
  }
}

function options(argv) {
  const result = { all: false, includeSelfEvolve: false, limit: DEFAULT_LIMIT, toolChars: DEFAULT_TOOL_CHARS, source: "pilotdeck" };
  const positional = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--all") result.all = true;
    else if (arg === "--include-self-evolve") result.includeSelfEvolve = true;
    else if (arg === "--query") result.query = argv[++index];
    else if (arg === "--limit") result.limit = Number(argv[++index]);
    else if (arg === "--tool-chars") result.toolChars = Number(argv[++index]);
    else if (arg === "--turns") result.turns = argv[++index];
    else if (arg === "--chunk-size") result.chunkSize = Number(argv[++index]);
    else if (arg === "--chunk") result.chunk = Number(argv[++index]);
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
  console.error("Usage: sessions.mjs list [--all] [--include-self-evolve] [--source pilotdeck|codex|auto] [--project substring] [--exclude-session id[,id]] [--query text] [--limit n]");
  console.error("       sessions.mjs read <sessionId> [--source pilotdeck|codex|auto] [--tool-chars n] [--turns start-end] [--chunk-size n --chunk k]");
  process.exitCode = 1;
}
