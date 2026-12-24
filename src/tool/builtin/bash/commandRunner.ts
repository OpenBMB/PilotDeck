import { spawn } from "node:child_process";
import { TextDecoder } from "node:util";
import { PilotDeckToolRuntimeError } from "../../protocol/errors.js";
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
  constructor(
    private readonly spawnShell: SpawnShell = spawn,
    private readonly createOutputDecoder: () => ShellOutputDecoder = createShellOutputDecoder,
  ) {}

  run(command: string, options: PilotDeckCommandOptions): Promise<PilotDeckCommandResult> {
    const startedAt = Date.now();
    return new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        throw new PilotDeckToolRuntimeError("tool_aborted", "Command cancelled before dispatch.");
      }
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
      let termination: "timeout" | "abort" | undefined;
      let forceFinish: NodeJS.Timeout | undefined;
      let closeFallback: NodeJS.Timeout | undefined;
      let settled = false;

      function killProcessGroup() {
        const pid = child.pid;
        if (!pid) return;
        if (isWindows) {
          try {
            const killer = spawn("taskkill", ["/pid", String(pid), "/t", "/f"], {
              stdio: "ignore",
              windowsHide: true,
            });
            killer.on("error", () => undefined);
            killer.unref();
          } catch { /* best-effort */ }
        } else {
          try { process.kill(-pid, "SIGTERM"); } catch { return; }
          // A descendant can survive its shell and close its pipes before escalation.
          setTimeout(() => {
            try { process.kill(-pid, "SIGKILL"); } catch { /* already dead */ }
          }, 3000).unref();
        }
      }

      const timeout = setTimeout(() => {
        // Windows can still be draining inherited pipes after the shell exited.
        if (!closeFallback) terminate("timeout");
      }, options.timeoutMs);

      function terminate(reason: "abort" | "timeout") {
        if (settled || termination) return;
        termination = reason;
        clearTimeout(timeout);
        if (closeFallback) {
          // The shell has already exited. Its PID is no longer ours to signal.
          finish(null, true);
          return;
        }
        killProcessGroup();
        forceFinish = setTimeout(() => {
          finish(null, true, "\n[PilotDeck] Process did not exit within 15s after termination; force-resolved.");
        }, 15_000).unref();
      }

      const onAbort = () => terminate("abort");
      const stdoutDecoder = this.createOutputDecoder();
      const stderrDecoder = this.createOutputDecoder();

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
        clearTimeout(forceFinish);
        options.signal?.removeEventListener("abort", onAbort);
        appendOutput("stdout", stdoutDecoder.flush());
        appendOutput("stderr", stderrDecoder.flush());
      }

      function finish(exitCode: number | null, detachPipes = false, diagnostic = "") {
        if (settled) return;
        cleanup();
        if (detachPipes) {
          child.stdout?.destroy();
          child.stderr?.destroy();
        }
        const result = {
          exitCode, stdout, stderr: stderr + diagnostic,
          timedOut: termination === "timeout", durationMs: Date.now() - startedAt,
        };
        if (termination === "abort") {
          reject(new PilotDeckToolRuntimeError("tool_aborted", "Command cancelled.", result));
        } else {
          resolve(result);
        }
      }

      function onData(stream: "stdout" | "stderr", decoder: ShellOutputDecoder, chunk: Buffer) {
        if (settled) return;
        // Drain active output, but bound reads from pipes held by descendants.
        if (closeFallback && Date.now() - startedAt < options.timeoutMs) closeFallback.refresh();
        appendOutput(stream, decoder.decode(chunk));
      }
      child.stdout?.on("data", (chunk: Buffer) => onData("stdout", stdoutDecoder, chunk));
      child.stderr?.on("data", (chunk: Buffer) => onData("stderr", stderrDecoder, chunk));
      child.on("error", (error) => {
        if (settled) return;
        if (termination) {
          finish(null, true);
        } else {
          cleanup();
          reject(error);
        }
      });
      child.on("exit", (exitCode) => {
        if (isWindows && !settled && !closeFallback) {
          closeFallback = setTimeout(() => finish(exitCode, true), 250).unref();
        }
      });
      child.on("close", (exitCode) => {
        finish(exitCode);
      });
      options.signal?.addEventListener("abort", onAbort, { once: true });
      if (options.signal?.aborted) onAbort();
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
        // Probe across transport chunks rather than committing on an ambiguous
        // first character. Bound buffering for commands without line breaks.
        pending = Buffer.from(bytes);
        return ascii;
      }

      pending = Buffer.alloc(0);
      return ascii + decoder.decode(bytes, { stream: true });
    },
    flush() {
      const selected = decoder ?? detectWindowsEncoding(pending, utf8Decoder, true) ?? utf8Decoder;
      const tail = decoder ? decoder.decode() : selected.decode(pending);
      pending = Buffer.alloc(0);
      return tail;
    },
  };
}

function detectWindowsEncoding(bytes: Buffer, utf8Decoder: TextDecoder, final = false): TextDecoder | undefined {
  // Strict decoding is only a probe. Once selected, the actual decoder must
  // accept arbitrary bytes, including a partial character at process exit.
  try {
    const probe = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    probe.decode(bytes, { stream: true });
  } catch {
    try {
      return new TextDecoder("gb18030");
    } catch {
      // A Node build without this legacy encoding can still display lossy UTF-8.
    }
  }
  return final || bytes.includes(0x0a) || bytes.length >= 4096 ? utf8Decoder : undefined;
}
