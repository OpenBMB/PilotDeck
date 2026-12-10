import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, symlink } from "node:fs/promises";
import { join } from "node:path";

export async function runPosixCommand(
  dir: string,
  command: string,
  signal?: AbortSignal,
) {
  const mac = process.platform === "darwin";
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
    '(allow file-write* (literal "/dev/null"))',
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
  return new Promise<{ passed: boolean; log: string }>((resolve, reject) => {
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
          'if ! IFS= read -r completed; then /bin/kill -KILL -- "-$1" 2>/dev/null; /bin/rm -rf "$2"; fi',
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
      if (monitor && !monitor.stdin.writableEnded) monitor.stdin.end("done\n");
    };
    child.once("error", (e) => {
      cleanup();
      reject(e);
    });
    child.once("exit", kill);
    child.once("close", (code, termination) => {
      cleanup();
      if (signal?.aborted) return reject(new Error("Cancelled."));
      if (timedOut) return reject(new Error("Isolated command timed out."));
      resolve({
        passed: code === 0,
        log:
          "Exit " +
          (code ?? termination) +
          "\n" +
          text
            .replaceAll(dir, "/workspace")
            .replaceAll(process.execPath, "node"),
      });
    });
  });
}
