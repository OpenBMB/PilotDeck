import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { resolveDefaultCommandShell } from "./commandShell.js";

export type TempPathDiagnostic = {
  code: "windows_tmp_path_mismatch";
  failedPath: string;
  sharedTempDirectory: string;
  suggestedSharedPath: string;
  gitBashPath?: string;
  message: string;
};

/** Diagnose a failed path without changing code, retrying writes or granting access. */
export async function diagnoseTempPathFailure(
  stderr: string,
  options: {
    cwd: string;
    env?: NodeJS.ProcessEnv;
    platform?: string;
    resolveBashTmp?: () => Promise<string | undefined>;
  },
): Promise<TempPathDiagnostic | undefined> {
  if ((options.platform ?? process.platform) !== "win32") return undefined;
  const workDir = options.env?.PILOTDECK_WORK_DIR;
  if (!workDir || !win32.isAbsolute(workDir)) return undefined;
  // pathlib formats a root-relative Windows path as '\\tmp\\file' in a traceback.
  const failedPath = /FileNotFoundError:[^\r\n]*['"](\/tmp(?:\/[^'"\r\n]*)?)['"]/u.exec(
    stderr.replaceAll("\\\\", "/"),
  )?.[1];
  if (!failedPath) return undefined;
  const suffix = failedPath.slice("/tmp".length).replace(/^\/+/u, "");
  const suggestedSharedPath = win32.join(workDir, suffix);
  let bashTmp: string | undefined;
  try {
    bashTmp = await (options.resolveBashTmp ?? (() => resolveGitBashTmp(options)))();
  } catch {
    // Diagnostics must never replace the original failure.
  }
  const gitBashPath = bashTmp && win32.isAbsolute(bashTmp) ? win32.join(bashTmp, suffix) : undefined;
  return {
    code: "windows_tmp_path_mismatch",
    failedPath,
    sharedTempDirectory: workDir,
    suggestedSharedPath,
    ...(gitBashPath ? { gitBashPath } : {}),
    message: [
      `Windows native Python and Git Bash can resolve ${JSON.stringify(failedPath)} differently.`,
      ...(gitBashPath ? [`If Git Bash created this file under /tmp, its native Windows path is ${JSON.stringify(gitBashPath)}; verify it before reading.`] : []),
      `For new temporary files, use ${JSON.stringify(suggestedSharedPath)} in both producer and consumer, or Python tempfile with the configured environment.`,
      "Setting TMPDIR/TMP/TEMP does not rewrite literal /tmp paths. No command was rewritten or retried; existing permissions still apply.",
    ].join(" "),
  };
}

async function resolveGitBashTmp(options: {
  cwd: string;
  env?: NodeJS.ProcessEnv;
}): Promise<string | undefined> {
  const shell = resolveDefaultCommandShell({ env: options.env });
  if (shell.kind !== "bash") return undefined;
  return new Promise(resolve => {
    execFile(shell.shell, shell.args("cygpath -w /tmp"), {
      cwd: options.cwd, env: options.env, windowsHide: true,
      timeout: 2000, maxBuffer: 16_384, encoding: "utf8",
    }, (error, stdout) => resolve(error ? undefined : stdout.trim()));
  });
}
