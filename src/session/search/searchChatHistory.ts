import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { resolveProjectPathFromId } from "../../pilot/resolveProjectPathFromId.js";
import { getPilotProjectChatDir } from "../../pilot/paths.js";
import { sanitizeSessionIdForPath } from "../storage/ProjectSessionStorage.js";
import { isInternalSession, listTranscriptPaths } from "../storage/SessionCatalog.js";
import { readSessionInfo } from "../storage/SessionList.js";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const SNIPPET_RADIUS = 60;

export type ChatHistorySearchRole = "user" | "assistant";

export type ChatHistorySearchMatch = {
  sessionId: string;
  sessionTitle: string;
  projectKey?: string;
  role: ChatHistorySearchRole;
  text: string;
  snippet: string;
  createdAt: string;
  lineNumber: number;
};

export type SearchChatHistoryOptions = {
  pilotHome: string;
  /** When omitted, searches all projects under pilotHome. */
  projectRoot?: string;
  query: string;
  limit?: number;
  caseSensitive?: boolean;
  regex?: boolean;
  role?: ChatHistorySearchRole | "all";
  sessionId?: string;
  includeInternal?: boolean;
};

export type SearchChatHistoryResult = {
  query: string;
  matches: ChatHistorySearchMatch[];
  truncated: boolean;
  sessionsScanned: number;
};

export type ParsedChatSearchArgs = {
  query: string;
  allProjects: boolean;
  limit?: number;
  regex?: boolean;
  caseSensitive?: boolean;
  role?: ChatHistorySearchRole | "all";
  sessionId?: string;
};

export function parseChatSearchArgs(raw: string): ParsedChatSearchArgs {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  let allProjects = false;
  let limit: number | undefined;
  let regex = false;
  let caseSensitive = false;
  let role: ChatHistorySearchRole | "all" | undefined;
  let sessionId: string | undefined;
  const queryParts: string[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === "--all" || token === "-a") {
      allProjects = true;
      continue;
    }
    if (token === "--regex" || token === "-E") {
      regex = true;
      continue;
    }
    if (token === "--case-sensitive") {
      caseSensitive = true;
      continue;
    }
    if (token === "--limit" || token === "-n") {
      const value = Number(tokens[index + 1]);
      if (Number.isFinite(value) && value > 0) {
        limit = Math.min(Math.floor(value), MAX_LIMIT);
        index += 1;
      }
      continue;
    }
    if (token === "--role" || token === "-r") {
      const value = tokens[index + 1];
      if (value === "user" || value === "assistant" || value === "all") {
        role = value;
        index += 1;
      }
      continue;
    }
    if (token === "--session" || token === "-s") {
      const value = tokens[index + 1];
      if (value) {
        sessionId = value;
        index += 1;
      }
      continue;
    }
    queryParts.push(token);
  }

  return {
    query: queryParts.join(" "),
    allProjects,
    limit,
    regex,
    caseSensitive,
    role,
    sessionId,
  };
}

export async function searchChatHistory(options: SearchChatHistoryOptions): Promise<SearchChatHistoryResult> {
  const query = options.query.trim();
  if (!query) {
    return { query, matches: [], truncated: false, sessionsScanned: 0 };
  }

  const requestedLimit = options.limit ?? DEFAULT_LIMIT;
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(1, Math.floor(requestedLimit)), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const matcher = buildMatcher(query, {
    caseSensitive: options.caseSensitive ?? false,
    regex: options.regex ?? false,
  });
  const roleFilter = options.role ?? "all";
  const includeInternal = options.includeInternal ?? false;

  const sessionFiles = await collectSessionFiles({
    pilotHome: options.pilotHome,
    projectRoot: options.projectRoot,
    sessionId: options.sessionId,
    includeInternal,
  });

  const matches: ChatHistorySearchMatch[] = [];
  const projectsDir = resolve(options.pilotHome, "projects");
  const projectKeys = new Map<string, string>();
  let sessionsScanned = 0;
  for (const file of sessionFiles) {
    sessionsScanned += 1;
    let sessionTitle: string | undefined;
    for await (const match of searchSessionFile(file, matcher, roleFilter)) {
      // A full page is only truncated when at least one more match exists.
      if (matches.length >= limit) return { query, matches, truncated: true, sessionsScanned };
      // Resolve the title once per matching file. A persisted session key can
      // differ from its on-disk filename (notably TUI paths and Windows).
      // A global scan enumerates storage IDs, not workspace paths. Resolve only
      // projects with returned hits; archived transcripts without a recoverable
      // workspace keep their previous storage label.
      let projectKey = options.projectRoot || projectKeys.get(file.projectKey);
      if (projectKey === undefined) {
        projectKey = await resolveProjectPathFromId(projectsDir, file.projectKey) ?? file.projectKey;
        projectKeys.set(file.projectKey, projectKey);
      }
      sessionTitle ??= (await readSessionInfo(file.path, file.sessionId, projectKey))?.summary ?? match.sessionId;
      matches.push({ ...match, sessionTitle, projectKey });
    }
  }

  return { query, matches, truncated: false, sessionsScanned };
}

type SessionFileTarget = {
  path: string;
  sessionId: string;
  projectKey: string;
};

type SearchableLine = {
  role: ChatHistorySearchRole;
  text: string;
  createdAt: string;
};

type Matcher = {
  test: (text: string) => boolean;
  findIndex: (text: string) => number;
};

function buildMatcher(
  query: string,
  options: { caseSensitive: boolean; regex: boolean },
): Matcher {
  if (options.regex) {
    const flags = options.caseSensitive ? "" : "i";
    const pattern = new RegExp(query, flags);
    return {
      test: (text) => pattern.test(text),
      findIndex: (text) => {
        pattern.lastIndex = 0;
        const match = pattern.exec(text);
        return match?.index ?? -1;
      },
    };
  }

  const needle = options.caseSensitive ? query : query.toLowerCase();
  return {
    test: (text) => {
      const haystack = options.caseSensitive ? text : text.toLowerCase();
      return haystack.includes(needle);
    },
    findIndex: (text) => {
      const haystack = options.caseSensitive ? text : text.toLowerCase();
      return haystack.indexOf(needle);
    },
  };
}

async function collectSessionFiles(options: {
  pilotHome: string;
  projectRoot?: string;
  sessionId?: string;
  includeInternal: boolean;
}): Promise<SessionFileTarget[]> {
  const sessions: SessionFileTarget[] = [];
  const target = options.sessionId ? sanitizeSessionIdForPath(options.sessionId) : undefined;
  const collect = async (chatDir: string, projectKey: string) => {
    for (const { path, sessionId } of await listTranscriptPaths(options.pilotHome, chatDir)) {
      if (target && sessionId !== target) continue;
      if (!options.includeInternal && isInternalSession(sessionId)) continue;
      sessions.push({ path, projectKey, sessionId });
    }
  };

  if (options.projectRoot) {
    await collect(getPilotProjectChatDir(options.projectRoot, options.pilotHome), options.projectRoot);
  } else {
    const projectsDir = resolve(options.pilotHome, "projects");
    const projects = await readdir(projectsDir, { withFileTypes: true }).catch(() => []);
    for (const project of projects) {
      if (project.isDirectory()) await collect(join(projectsDir, project.name, "chats"), project.name);
    }
  }
  return sessions;
}

async function* searchSessionFile(
  file: SessionFileTarget,
  matcher: Matcher,
  roleFilter: ChatHistorySearchRole | "all",
): AsyncGenerator<Omit<ChatHistorySearchMatch, "sessionTitle" | "projectKey">> {
  const stream = createReadStream(file.path, { encoding: "utf8" });
  const reader = createInterface({ input: stream, crlfDelay: Infinity });
  let lineNumber = 0;
  try {
    for await (const line of reader) {
      lineNumber += 1;
      if (!line.trim()) continue;

      let entry: unknown;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }
      if (!isRecord(entry)) continue;
      const sessionId = typeof entry.sessionId === "string" ? entry.sessionId : file.sessionId;
      for (const item of extractSearchableLines(entry)) {
        if (roleFilter !== "all" && item.role !== roleFilter) continue;
        if (!matcher.test(item.text)) continue;
        yield { ...item, sessionId, snippet: buildSnippet(item.text, matcher), lineNumber };
      }
    }
  } catch (error) {
    // A concurrent deletion after directory enumeration is harmless.
    if (!isRecord(error) || error.code !== "ENOENT") throw error;
  } finally {
    reader.close();
    stream.destroy();
  }
}

function extractSearchableLines(entry: Record<string, unknown>): SearchableLine[] {
  const createdAt = typeof entry.createdAt === "string" ? entry.createdAt : "";
  const type = entry.type;

  if (type === "accepted_input" && Array.isArray(entry.messages)) {
    const text = extractCanonicalText(entry.messages);
    if (text) {
      return [{ role: "user", text, createdAt }];
    }
    return [];
  }

  if ((type === "assistant_message" || type === "durable_message") && isRecord(entry.message)) {
    const text = extractCanonicalText([entry.message]);
    if (text) {
      const role = type === "durable_message" && entry.message.role === "user" ? "user" : "assistant";
      return [{ role, text, createdAt }];
    }
  }

  return [];
}

function extractCanonicalText(messages: unknown[]): string | undefined {
  const parts: string[] = [];
  for (const message of messages) {
    if (!isRecord(message) || !Array.isArray(message.content)) continue;
    for (const block of message.content) {
      if (!isRecord(block) || block.type !== "text") continue;
      const text = block.text;
      if (typeof text === "string" && text.trim()) {
        parts.push(text.trim());
      }
    }
  }
  return parts.length > 0 ? parts.join("\n") : undefined;
}

function buildSnippet(text: string, matcher: Matcher): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const matchIndex = matcher.findIndex(normalized);
  const center = matchIndex >= 0 ? matchIndex : 0;
  const start = Math.max(0, center - SNIPPET_RADIUS);
  const end = Math.min(normalized.length, center + SNIPPET_RADIUS);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < normalized.length ? "..." : "";
  return `${prefix}${normalized.slice(start, end)}${suffix}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
