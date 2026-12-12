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
  try {
    // Hash on the server in bounded chunks, independent of the file preview cap.
    // lstat/readlink semantics also cover dangling or external symlink targets.
    const info = await workspace.call<{ version: string; type: string }>("fs.fingerprint", { path: relative });
    if (info.type !== "directory") return info.version;
    // A Git directory entry is a submodule: staging records its HEAD, not the
    // directory bytes. Include dirty status so the review refreshes as well.
    const head = await remoteGit(workspace, ["-C", relative, "rev-parse", "HEAD"]);
    const status = await remoteGit(workspace, ["-C", relative, "status", "--porcelain=v1", "-z", "--untracked-files=all"]);
    return createHash("sha256").update(JSON.stringify([head.stdout, status.stdout])).digest("hex");
  } catch (error) { if (/No such file|os error 2\b/.test(String(error))) return "absent"; throw error; }
}
