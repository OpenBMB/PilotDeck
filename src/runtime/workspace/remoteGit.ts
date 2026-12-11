import { posix } from "node:path";
import { createHash } from "node:crypto";
import type { SshWorkspace } from "./SshWorkspace.js";

export const shellQuote = (value: string) => `'${value.replace(/'/g, `'"'"'`)}'`;
export async function remoteGit(workspace: SshWorkspace, args: string[]) {
  const result = await workspace.run(`git:${workspace.location.rootPath}`, ["git", ...args].map(shellQuote).join(" "), { timeoutMs: 90_000 });
  if (result.truncated) throw new Error("Remote Git output exceeded the buffer limit; narrow the request.");
  if (result.exitCode !== 0) throw Object.assign(new Error(result.stderr || `Git exited with ${result.exitCode}`), { stderr: result.stderr });
  return { stdout: result.stdout, stderr: result.stderr };
}
export async function remoteFileFingerprint(workspace: SshWorkspace, relative: string) {
  if (posix.isAbsolute(relative) || relative.split("/").includes("..")) throw new Error("Invalid repository path.");
  try { const file = await workspace.read(relative), info = await workspace.stat(relative); return createHash("sha256").update(JSON.stringify([file.version, info.mode, info.mtimeMs])).digest("hex"); }
  catch (error) { if (/No such file|os error 2\b/.test(String(error))) return "absent"; throw error; }
}
