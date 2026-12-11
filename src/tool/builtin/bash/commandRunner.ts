import { spawn } from "node:child_process";
import { TextDecoder } from "node:util";
import { resolveDefaultCommandShell } from "../../../runtime/commandShell.js";

export type PilotDeckCommandOptions = {
  cwd: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs: number;
  signal?: AbortSignal;
  /** Called on each stdout chunk as it arrives. Errors thrown by the callback are swallowed. */
  onStdout?: (chunk: string) => void;
  /** Called on each stderr chunk as it arrives. Errors thrown by the callback are swallowed. */
  onStderr?: (chunk: string) => void;
};

export type PilotDeckCommandResult = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  durationMs: number;
};

export type PilotDeckCommandRunner = {
  run(command: string, options: PilotDeckCommandOptions): Promise<PilotDeckCommandResult>;
};

type SpawnShell = typeof spawn;

export class NodeShellCommandRunner implements PilotDeckCommandRunner {
  constructor(private readonly spawnShell: SpawnShell = spawn) {}

  run(command: string, options: PilotDeckCommandOptions): Promise<PilotDeckCommandResult> {
    const startedAt = Date.now();
    return new Promise((resolve, reject) => {
      const isWindows = process.platform === "win32";
      const shell = resolveDefaultCommandShell({ env: options.env });
      const child = this.spawnShell(shell.shell, shell.args(command), {
        cwd: options.cwd,
        env: options.env,
        detached: !isWindows,
        windowsHide: isWindows,
        windowsVerbatimArguments: shell.windowsVerbatimArguments,
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";
      let timedOut = false;
      let settled = false;

      function killProcessGroup() {
        const pid = child.pid;
        if (!pid) return;
        if (process.platform === "win32") {
          try {
            const killer = spawn("taskkill", ["/pid", String(pid), "/t", "/f"], {
              stdio: "ignore",
              windowsHide: true,
            });
            killer.on("error", () => undefined);
            killer.unref();
          } catch { /* best-effort */ }
        } else {
          try { process.kill(-pid, "SIGTERM"); } catch { /* already dead */ }
          setTimeout(() => {
            try { process.kill(-pid, "SIGKILL"); } catch { /* already dead */ }
          }, 3000).unref();
        }
      }

      const timeout = setTimeout(() => {
        timedOut = true;
        killProcessGroup();
        forceResolveAfterKill();
      }, options.timeoutMs);

      const ABORT_FORCE_RESOLVE_MS = 15_000;

      function forceResolveAfterKill() {
        setTimeout(() => {
          if (settled) return;
          cleanup();
          resolve({
            exitCode: null,
            stdout,
            stderr: stderr + "\n[PilotDeck] Process did not exit within 15s after termination; force-resolved.",
            timedOut: true,
            durationMs: Date.now() - startedAt,
          });
        }, ABORT_FORCE_RESOLVE_MS).unref();
      }

      const onAbort = () => {
        if (settled) return;
        killProcessGroup();
        forceResolveAfterKill();
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      const stdoutDecoder = createShellOutputDecoder();
      const stderrDecoder = createShellOutputDecoder();
      let closeFallback: ReturnType<typeof setTimeout> | undefined;

      function appendOutput(stream: "stdout" | "stderr", text: string) {
        if (!text) return;
        const callback = stream === "stdout" ? options.onStdout : options.onStderr;
        if (stream === "stdout") stdout += text;
        else stderr += text;
        try {
          callback?.(text);
        } catch {
          // A progress sink must not interrupt output collection.
        }
      }

      function cleanup() {
        settled = true;
        clearTimeout(timeout);
        clearTimeout(closeFallback);
        options.signal?.removeEventListener("abort", onAbort);
        appendOutput("stdout", stdoutDecoder.flush());
        appendOutput("stderr", stderrDecoder.flush());
      }

      function finish(exitCode: number | null) {
        if (settled) return;
        cleanup();
        resolve({
          exitCode,
          stdout,
          stderr,
          timedOut,
          durationMs: Date.now() - startedAt,
        });
      }

      child.stdout?.on("data", (chunk: Buffer) => {
        if (!settled) appendOutput("stdout", stdoutDecoder.decode(chunk));
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        if (!settled) appendOutput("stderr", stderrDecoder.decode(chunk));
      });
      child.on("error", (error) => {
        if (settled) return;
        cleanup();
        if (options.signal?.aborted) {
          resolve({
            exitCode: null,
            stdout,
            stderr,
            timedOut: true,
            durationMs: Date.now() - startedAt,
          });
          return;
        }
        reject(error);
      });
      child.on("exit", (exitCode) => {
        if (process.platform !== "win32" || settled || closeFallback) {
          return;
        }
        closeFallback = setTimeout(() => finish(exitCode), 250);
        closeFallback.unref();
      });
      child.on("close", (exitCode) => {
        finish(exitCode);
      });
    });
  }
}

export type ShellOutputDecoder = {
  decode(chunk: Buffer): string;
  flush(): string;
};

export function createShellOutputDecoder(platform = process.platform): ShellOutputDecoder {
  if (platform !== "win32") {
    const decoder = new TextDecoder("utf-8");
    return {
      decode: (chunk) => decoder.decode(chunk, { stream: true }),
      flush: () => decoder.decode(),
    };
  }

  return createWindowsShellOutputDecoder();
}

export function decodeShellOutput(chunk: Buffer): string {
  if (process.platform !== "win32") {
    return chunk.toString("utf8");
  }
  const decoder = createWindowsShellOutputDecoder();
  return decoder.decode(chunk) + decoder.flush();
}

function createWindowsShellOutputDecoder(): ShellOutputDecoder {
  const utf8Decoder = new TextDecoder("utf-8");
  let decoder: TextDecoder | undefined;
  let pending = Buffer.alloc(0);
  return {
    decode(chunk) {
      if (decoder) return decoder.decode(chunk, { stream: true });

      const first = pending.length ? 0 : chunk.findIndex(byte => byte >= 0x80);
      if (first === -1) return utf8Decoder.decode(chunk, { stream: true });

      const ascii = utf8Decoder.decode(chunk.subarray(0, first), { stream: true });
      const bytes = pending.length ? Buffer.concat([pending, chunk]) : chunk.subarray(first);
      decoder = detectWindowsEncoding(bytes, utf8Decoder);
      if (!decoder) {
        // Only the incomplete first character (at most three bytes) is held.
        pending = Buffer.from(bytes);
        return ascii;
      }

      pending = Buffer.alloc(0);
      return ascii + decoder.decode(bytes, { stream: true });
    },
    flush() {
      const tail = decoder ? decoder.decode() : pending.toString("utf8");
      pending = Buffer.alloc(0);
      return tail;
    },
  };
}

function detectWindowsEncoding(bytes: Buffer, utf8Decoder: TextDecoder): TextDecoder | undefined {
  // Strict decoding is only a probe. Once selected, the actual decoder must
  // accept arbitrary bytes, including a partial character at process exit.
  try {
    const probe = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    if (!probe.decode(bytes, { stream: true })) return undefined;
  } catch {
    try {
      return new TextDecoder("gb18030");
    } catch {
      // A Node build without this legacy encoding can still display lossy UTF-8.
    }
  }
  return utf8Decoder;
}
