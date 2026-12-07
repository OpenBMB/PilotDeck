import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
  mkdtemp,
  mkdir,
  readdir,
  realpath,
  rm,
  symlink,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  collectOutputFiles,
  putFile,
  snapshot,
  textMaterial,
} from "./workspace.js";

const mac =
  process.platform === "darwin" && existsSync("/usr/bin/sandbox-exec");
const linux = process.platform === "linux" && existsSync("/usr/bin/bwrap");
export const hasIsolatedCommands = mac || linux;

/** Checks use a throwaway copy. Even pwd / stack traces cannot reveal the host project path. */
export async function runIsolatedCommand(
  files: ReadonlyMap<string, Buffer>,
  command: string,
  signal?: AbortSignal,
  outputPaths: readonly string[] = [],
  outputDirectories: readonly string[] = [],
  allWorkspaceOutputs = false,
): Promise<{ passed: boolean; log: string; outputs: Map<string, Buffer> }> {
  if (!hasIsolatedCommands)
    throw new Error("An isolated command runner is unavailable.");
  signal?.throwIfAborted();
  const dir = await realpath(
    await mkdtemp(join(mac ? "/private/tmp" : tmpdir(), "pilotdeck-check-")),
  );
  try {
    for (const [name, bytes] of files) await putFile(dir, name, bytes);
    await mkdir(join(dir, ".tmp"), { recursive: true });
    const runtimeBin = mac
      ? await mkdtemp(join(dir, ".tmp", "runtime-"))
      : "/run/pilotdeck";
    if (mac) await symlink(process.execPath, join(runtimeBin, "node"));
    const system = [
      "/bin",
      "/usr/bin",
      "/usr/lib",
      "/usr/share",
      "/System/Library",
      "/Library/Apple",
    ];
    const profile = [
      '(version 1)(deny default)(import "dyld-support.sb")(allow process-exec process-fork sysctl-read)(allow signal (target self))',
      '(allow file-read-metadata (literal "/") (literal "/private") (literal "/private/tmp") (literal "/usr") (literal "/System"))',
      '(allow file-read* (literal "/private/var/select/sh"))',
      "(allow file-read* file-map-executable " +
        system.map((p) => "(subpath " + JSON.stringify(p) + ")").join(" ") +
        ' (literal "/dev/null") (literal "/dev/urandom") (literal ' +
        JSON.stringify(process.execPath) +
        "))",
      "(allow file-read* file-write* (subpath " + JSON.stringify(dir) + "))",
    ].join("\n");
    const shell = [
      "/bin/sh",
      "-c",
      'ulimit -f 8192 && ulimit -t 300 && exec /bin/sh -c "$1"',
      "worker",
      command,
    ];
    const args = mac
      ? ["-p", profile, ...shell]
      : [
          "--unshare-all",
          "--die-with-parent",
          "--new-session",
          ...[
            "/usr/bin",
            "/usr/lib",
            "/usr/lib64",
            "/usr/share",
            "/bin",
            "/lib",
            "/lib64",
          ]
            .filter(existsSync)
            .flatMap((p) => ["--ro-bind", p, p]),
          "--dir",
          "/run/pilotdeck",
          "--ro-bind",
          process.execPath,
          "/run/pilotdeck/node",
          "--proc",
          "/proc",
          "--dev",
          "/dev",
          "--tmpfs",
          "/tmp",
          "--bind",
          dir,
          "/workspace",
          "--chdir",
          "/workspace",
          ...shell,
        ];
    const result = await new Promise<{ passed: boolean; log: string }>(
      (resolve, reject) => {
        const child = spawn(
          mac ? "/usr/bin/sandbox-exec" : "/usr/bin/bwrap",
          args,
          {
            cwd: dir,
            detached: true,
            stdio: ["ignore", "pipe", "pipe"],
            env: {
              PATH: runtimeBin + ":/usr/bin:/bin",
              HOME: mac ? dir : "/workspace",
              WORKSPACE: mac ? dir : "/workspace",
              TMPDIR: mac ? join(dir, ".tmp") : "/tmp",
              LANG: "C",
              NODE: join(runtimeBin, "node"),
            },
          },
        );
        let text = "",
          timedOut = false;
        const kill = () => {
          if (child.pid)
            try {
              process.kill(-child.pid, "SIGKILL");
            } catch {
              /* exited */
            }
        };
        // Pipe EOF survives an abrupt Gateway exit. The independent supervisor
        // then stops the command group and removes its disposable workspace.
        const monitor =
          child.pid &&
          spawn(
            "/bin/sh",
            [
              "-c",
              'if ! IFS= read -r completed; then kill -KILL -- "-$1" 2>/dev/null; /bin/rm -rf "$2"; fi',
              "worker-supervisor",
              String(child.pid),
              dir,
            ],
            { stdio: ["pipe", "ignore", "ignore"], env: {}, detached: true },
          );
        if (monitor) {
          monitor.once("error", kill);
          monitor.stdin.on("error", kill);
        }
        const timer = setTimeout(() => {
          timedOut = true;
          kill();
        }, 5 * 60_000);
        const capture = (chunk: Buffer) => {
          text = (text + chunk.toString()).slice(-16000);
        };
        child.stdout.on("data", capture);
        child.stderr.on("data", capture);
        signal?.addEventListener("abort", kill, { once: true });
        if (signal?.aborted) kill();
        const cleanup = () => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", kill);
          kill();
          if (monitor && !monitor.stdin.writableEnded)
            monitor.stdin.end("done\n");
        };
        child.once("error", (e) => {
          cleanup();
          reject(e);
        });
        child.once("exit", kill);
        child.once("close", (code, termination) => {
          cleanup();
          if (signal?.aborted) return reject(new Error("Cancelled."));
          resolve({
            passed: !timedOut && code === 0,
            log:
              (timedOut ? "Timeout" : "Exit " + (code ?? termination)) +
              "\n" +
              text
                .replaceAll(dir, "/workspace")
                .replaceAll(process.execPath, "node"),
          });
        });
      },
    );
    signal?.throwIfAborted();
    const outputs = new Map<string, Buffer>();
    if (result.passed) {
      for (const p of new Set([
        ...outputPaths,
        ...(await collectOutputFiles(
          dir,
          allWorkspaceOutputs
            ? (await readdir(dir)).filter((name) => name !== ".tmp")
            : outputDirectories,
        )),
      ])) {
        const bytes = await snapshot(
          dir,
          p,
          Math.max(512 * 1024, files.get(p)?.length ?? 0),
        );
        if (bytes && !files.get(p)?.equals(bytes)) {
          textMaterial(bytes);
          if (
            outputs.size >= 128 ||
            [...outputs.values()].reduce(
              (sum, b) => sum + b.length,
              bytes.length,
            ) >
              8 * 1024 * 1024
          )
            throw new Error("Output change set exceeds workspace limits.");
          outputs.set(p, bytes);
        }
      }
    }
    return { ...result, outputs };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
