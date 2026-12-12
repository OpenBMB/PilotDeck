import { isAbsolute, relative, resolve } from "node:path";
import { splitBashCommands } from "../../tool/builtin/bash/parser.js";
import { resolveRealWritePath } from "../../tool/builtin/filesystem/pathSafety.js";

export type ApprovalContext = {
  intent: string;
  provider: string;
  model: string;
};

export type ReviewInput = ApprovalContext & {
  cwd: string;
  toolName: string;
  input: unknown;
};

// Never send arbitrary tool arguments, file bodies, URL parameters, or credentials to a reviewer.
// An ambiguous operation remains on the normal human permission path.
const sensitive = /(?:\b(?:password|passwd|authorization|bearer|cookie|token|api[-_ ]?key|secret|private[-_ ]?key|credential)\b|(?:sk|gh[pousr])[-_][\w-]{8,}|[\w-]{32,}|:\/\/[^/\s]+@|[?&][^=\s]+=|密码|密钥|令牌|凭据|验证码)/iu;
const privatePath = /(?:^|[\s"'=\\/])(?:\.env(?:\..*)?|\.ssh|\.git|\.aws|\.pilotdeck|\.npmrc|\.gnupg|\.config|\.github|\.vscode|\.bashrc|\.zshrc|id_rsa|credentials?|pilotdeck\.yaml|permissions\.json|package\.json|\.gitmodules)(?:[\s"'\\/]|$)|\.(?:pem|key|p12|pfx)$/iu;

function shellAction(command: unknown) {
  if (typeof command !== "string" || command.length > 512 || sensitive.test(command) || privatePath.test(command)) return;
  const parsed = splitBashCommands(command);
  if (!parsed || parsed.hasError || parsed.commands.length !== 1 || /[;&|<>$\x60\\\r\n]/u.test(command)) return;
  // Only bounded development commands. Arbitrary interpreters, privilege changes,
  // terminal input, destructive operations and external publishing stay manual.
  const text = command.trim();
  // Keep arguments closed: package manager flags can select a different working
  // directory, registry or executable. Unknown options go to a human.
  const projectScript = /^(?:pnpm|npm|yarn|bun) (?:test|lint|build|run (?:test|lint|build|typecheck))(?: (?:--run|--silent|--no-color|--watch=false))*$/u;
  const dependencies = /^(?:pnpm|npm|yarn|bun) (?:install|ci)(?: (?:--frozen-lockfile|--ignore-scripts|--offline))*$/u;
  const compiled = /^(?:(?:cargo|go) (?:test|check|build)(?: \.\/\.\.\.)?|pytest(?: -q)?)$/u;
  if (!projectScript.test(text) && !dependencies.test(text) && !compiled.test(text)) return;
  return { command, effect: "May execute project or dependency scripts and change workspace files." };
}

function fileAction(input: Record<string, unknown>, cwd: string, tool: string) {
  const path = input.file_path ?? input.filePath;
  if (typeof path !== "string" || !path || path.length > 512 || privatePath.test(path) || sensitive.test(path)) return;
  const absolute = resolve(cwd, path);
  const real = resolveRealWritePath(absolute);
  const root = resolveRealWritePath(cwd);
  if (!real || !root) return;
  const name = relative(root, real);
  if (!name || isAbsolute(name) || name.startsWith("..") || privatePath.test(name) || sensitive.test(name)) return;
  const body = tool === "write_file" ? input.content : input.new_string;
  if (tool === "edit_file" && (typeof input.old_string !== "string" || input.old_string.length > 100_000)) return;
  if (typeof body !== "string" || !body.trim() || body.length > 100_000 || input.replace_all === true) return;
  return { path: name, characters: body.length, effect: tool === "write_file" ? "Create or overwrite file" : "Edit part of file" };
}

export function buildReviewInput(request: ReviewInput) {
  const { intent, toolName, cwd } = request;
  if (!intent.trim() || intent.length > 1200 || /(?:\x60{3}|-----BEGIN|\b(?:ssh-|data:)|[\w.-]+@[\w.-]+\.[a-z]{2,})/iu.test(intent) || sensitive.test(intent) || privatePath.test(intent)) return;
  if (!request.input || typeof request.input !== "object") return;
  const input = request.input as Record<string, unknown>;
  const action = (() => {
    switch (toolName) {
      case "bash": return shellAction(input.command);
      case "write_file":
      case "edit_file": return fileAction(input, cwd, toolName);
      case "web_search": {
        const query = input.query;
        if (typeof query === "string" && query.trim() && query.length <= 320 && !sensitive.test(query) && !privatePath.test(query)) {
          return { query, effect: "Send query to search provider" };
        }
        return;
      }
      case "web_fetch": {
        if (typeof input.url !== "string" || input.url.length > 512 || sensitive.test(input.url)) return;
        let url: URL;
        try { url = new URL(input.url); } catch { return; }
        if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.port
          || !/^[\w.-]+\.[a-z]{2,}$/i.test(url.hostname) || /\.(?:local|internal|localhost)$/i.test(url.hostname)
          || /%/u.test(url.pathname) || privatePath.test(url.pathname)) return;
        return { url: url.href, effect: "Fetch public web page" };
      }
    }
  })();
  if (action) return { userIntent: intent, tool: toolName, action };
}
