import { randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import { TerminalTextStream } from "./TerminalTextStream.js";
import type { IPty } from "node-pty";
import { resolveDefaultCommandShell, terminalShellArgs, type CommandShellKind } from "../commandShell.js";

export type TerminalInput = {
  command: string;
  terminal_id?: string;
  is_input?: boolean;
  close?: boolean;
  wait_ms?: number;
  offset?: number;
  lifecycle?: "service" | "finite";
};

export type TerminalOutput = {
  terminal_id: string;
  status: "running" | "exited" | "closed";
  output: string;
  nextOffset: number;
  totalChars: number;
  truncated: boolean;
  hasMore: boolean;
  exitCode: number | null;
  closeReason?: string;
};

type TerminalContext = {
  sessionId: string;
  cwd: string;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  onOutput?: (chunk: string) => void;
  /** Finite local writes retain their checkpoint lease until the process exits. */
  onSettled?: () => Promise<void>;
};

type TerminalEntry = {
  id: string;
  owner: string;
  pty: IPty;
  ptyDisposed: boolean;
  ptyReady: boolean;
  status: TerminalOutput["status"];
  exitCode: number | null;
  closeReason?: string;
  output: string;
  totalChars: number;
  cursor: number;
  touchedAt: number;
  busy: boolean;
  listeners: Set<() => void>;
  onOutput?: (chunk: string) => void;
  settled?: Promise<void>;
  settleError?: unknown;
  onSettled?: () => Promise<void>;
};

export type PersistentTerminalOptions = {
  maxTerminals?: number;
  maxOutputChars?: number;
  maxReadChars?: number;
  idleTimeoutMs?: number;
  now?: () => number;
};

/** Owns real PTYs, independent of a model turn or a tool's observation window. */
export class PersistentTerminalRuntime {
  private readonly entries = new Map<string, TerminalEntry>();
  private readonly timer: ReturnType<typeof setInterval>;
  private disposed = false;
  private starting = 0;
  private readonly maxTerminals: number;
  private readonly maxOutputChars: number;
  private readonly maxReadChars: number;
  private readonly idleTimeoutMs: number;
  private readonly now: () => number;

  constructor(options: PersistentTerminalOptions = {}) {
    this.maxTerminals = positive(options.maxTerminals, 8);
    this.maxOutputChars = positive(options.maxOutputChars, 256_000);
    this.maxReadChars = Math.max(2, positive(options.maxReadChars, 32_000));
    this.idleTimeoutMs = positive(options.idleTimeoutMs, 30 * 60_000);
    this.now = options.now ?? Date.now;
    this.timer = setInterval(() => this.sweep(), Math.min(this.idleTimeoutMs, 60_000));
    this.timer.unref();
  }

  async execute(input: TerminalInput, context: TerminalContext): Promise<TerminalOutput> {
    let entry: TerminalEntry;
    try {
      validateTerminalInput(input);
      context.signal?.throwIfAborted();
      if (this.disposed) throw new Error("Terminal runtime has closed. Open a terminal in a new session.");
      this.sweep();
      entry = input.terminal_id
        ? this.find(input.terminal_id, context.sessionId)
        : await this.start(input.command, context);
    } catch (error) {
      if (!input.terminal_id) await context.onSettled?.();
      throw error;
    }
    if (entry.busy) throw new Error("This terminal already has an active call. Wait for it before sending more input.");
    entry.busy = true;
    entry.touchedAt = this.now();
    entry.onOutput = context.onOutput;
    // Cancellation terminates the owned process; a normal wait deadline never does.
    const abort = () => this.terminate(entry, "cancelled");
    context.signal?.addEventListener("abort", abort, { once: true });
    try {
      if (context.signal?.aborted) abort();
      context.signal?.throwIfAborted();
      const offset = input.offset ?? entry.cursor;
      if (offset > entry.totalChars) throw new Error("Output offset is beyond this terminal's output.");
      if (input.close) {
        this.terminate(entry, "closed by caller");
      } else if (input.terminal_id && input.is_input && input.command) {
        if (entry.status !== "running") throw new Error("This terminal has ended; input was not sent. Open a new terminal explicitly.");
        // ConPTY treats CR as Enter; LF alone only moves the cursor.
        entry.pty.write(process.platform === "win32" ? input.command.replace(/\r?\n/g, "\r") : input.command);
      }
      await this.observe(entry, offset, input.wait_ms ?? 1_000, context.signal);
      context.signal?.throwIfAborted();
      if (entry.settled) await entry.settled;
      if (entry.settleError) throw entry.settleError;
      const result = this.read(entry, offset);
      entry.cursor = result.nextOffset;
      return result;
    } finally {
      context.signal?.removeEventListener("abort", abort);
      entry.onOutput = undefined;
      entry.busy = false;
      entry.touchedAt = this.now();
    }
  }

  /** Includes starting processes in the Gateway's active-work/quit count. */
  activeCount(): number {
    return this.starting + [...this.entries.values()].filter(entry => entry.status === "running").length;
  }

  /** Closes parent and subagent terminals owned by this session runtime. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    clearInterval(this.timer);
    for (const entry of this.entries.values()) this.terminate(entry, "session disposed");
    this.entries.clear();
  }

  private find(id: string, owner: string): TerminalEntry {
    const entry = this.entries.get(id);
    if (!entry || entry.owner !== owner) throw new Error("Unknown terminal in this session. It may have expired; open a new terminal explicitly.");
    return entry;
  }

  private async start(command: string, context: TerminalContext): Promise<TerminalEntry> {
    const active = [...this.entries.values()].filter(entry => entry.status === "running").length;
    if (active + this.starting >= this.maxTerminals) throw new Error("Terminal limit reached. Close an existing terminal first.");
    this.starting++;
    try {
      // Lazy load keeps native PTY availability out of unrelated tool startup.
      const { spawn } = await import("node-pty");
      context.signal?.throwIfAborted();
      if (this.disposed) throw new Error("Terminal runtime has closed.");
      const env = Object.fromEntries(Object.entries({ ...process.env, ...context.env })
        .filter((pair): pair is [string, string] => typeof pair[1] === "string"));
      const shell = resolveDefaultCommandShell({ env });
      // A noninteractive launcher exits with its foreground program. In
      // particular, exiting SSH must never expose a waiting local shell prompt.
      const pty = spawn(shell.shell, terminalShellArgs(shell, command), {
        cwd: context.cwd, env, name: "xterm-256color", cols: 120, rows: 40,
      });
      const entry: TerminalEntry = {
        id: randomUUID(), owner: context.sessionId, pty, ptyDisposed: false,
        ptyReady: process.platform !== "win32", status: "running", exitCode: null,
        output: "", totalChars: 0, cursor: 0, touchedAt: this.now(), busy: false,
        listeners: new Set(), onSettled: context.onSettled,
      };
      this.entries.set(entry.id, entry);
      const text = new TerminalTextStream();
      const dataSubscription = pty.onData(raw => {
        if (!entry.ptyReady) {
          entry.ptyReady = true;
          // node-pty marks ConPTY ready after dispatching the first data event.
          // Killing its shell earlier can strand its deferred kill forever.
          if (entry.status === "closed") queueMicrotask(() => this.killOwnedProcess(entry, shell.kind));
        }
        const chunk = text.write(raw);
        entry.totalChars += chunk.length;
        entry.output = (entry.output + chunk).slice(-this.maxOutputChars);
        try { entry.onOutput?.(chunk); } catch { /* Progress sinks are best effort. */ }
        for (const notify of entry.listeners) notify();
      });
      const exitSubscription = pty.onExit(event => {
        entry.exitCode = event.exitCode;
        if (entry.status === "running") entry.status = "exited";
        dataSubscription.dispose();
        exitSubscription.dispose();
        // node-pty's Windows output worker outlives the shell unless the PTY is
        // disposed explicitly, even after a natural exit.
        if (process.platform === "win32") this.disposePty(entry);
        this.settle(entry);
        for (const notify of entry.listeners) notify();
      });
      return entry;
    } finally {
      this.starting--;
    }
  }

  private settle(entry: TerminalEntry): void {
    if (entry.settled) return;
    const finish = entry.onSettled;
    entry.onSettled = undefined;
    entry.settled = Promise.resolve().then(() => finish?.()).catch(error => {
      entry.settleError = error;
    });
  }

  private disposePty(entry: TerminalEntry, children: number[] = []): void {
    if (entry.ptyDisposed) return;
    entry.ptyDisposed = true;
    try {
      if (process.platform === "win32") closeWindowsPty(entry.pty, children);
      else entry.pty.kill();
    } catch { /* Already exited. */ }
  }

  private terminate(entry: TerminalEntry, reason: string): void {
    if (entry.status !== "running") return;
    entry.status = "closed";
    entry.closeReason = reason;
    if (entry.ptyReady) this.killOwnedProcess(entry);
    for (const notify of entry.listeners) notify();
  }

  private async killOwnedProcess(entry: TerminalEntry, startupShell?: CommandShellKind): Promise<void> {
    if (entry.ptyDisposed) return;
    if (process.platform === "win32") {
      // node-pty 1.1 starts enumerating the console and closes it immediately.
      // AttachConsole then races shell exit, leaving some foreground jobs alive.
      const deadline = performance.now() + 2000;
      let children = await windowsConsoleChildren(entry.pty, deadline);
      // Git Bash can still be starting its foreground program after two
      // snapshots show only the launcher and inner shell. Space out fresh
      // queries during startup, sharing one deadline and never merging PIDs.
      const retries = startupShell === "bash" ? [0, 100, 250, 500] : startupShell ? [0] : [];
      for (const wait of retries) {
        if (entry.ptyDisposed || (children && children.length >= 2) || performance.now() + wait >= deadline) break;
        if (wait) await delay(wait);
        if (entry.ptyDisposed) return;
        children = await windowsConsoleChildren(entry.pty, deadline);
      }
      if (entry.ptyDisposed) return; // A natural exit invalidates the snapshot.
      // Closing the console while the shell still owns it releases conhost.
      this.disposePty(entry, children);
      return;
    }
    // Interactive shells give foreground jobs a separate process group; a
    // group kill of the launcher alone leaves jobs that ignore SIGHUP alive.
    killDescendants(entry.pty.pid);
    try { process.kill(-entry.pty.pid, "SIGKILL"); } catch { /* Already exited. */ }
    this.disposePty(entry);
  }

  private sweep(): void {
    for (const entry of this.entries.values()) {
      if (!entry.busy && this.now() - entry.touchedAt >= this.idleTimeoutMs) {
        this.terminate(entry, "idle timeout");
        this.entries.delete(entry.id);
      }
    }
    // Bound retained exit records too, while leaving recent output readable.
    for (const [id, entry] of this.entries) {
      if (this.entries.size <= this.maxTerminals * 2) break;
      if (!entry.busy && entry.status !== "running") this.entries.delete(id);
    }
  }

  private observe(entry: TerminalEntry, offset: number, waitMs: number, signal?: AbortSignal): Promise<void> {
    if (entry.status !== "running" || waitMs === 0 || entry.totalChars > offset) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        entry.listeners.delete(done);
        signal?.removeEventListener("abort", done);
        resolve();
      };
      const timer = setTimeout(done, waitMs);
      entry.listeners.add(done);
      signal?.addEventListener("abort", done, { once: true });
      if (signal?.aborted) done();
    });
  }

  private read(entry: TerminalEntry, requested: number): TerminalOutput {
    const base = entry.totalChars - entry.output.length;
    let start = Math.max(requested, base);
    // Do not split UTF-16 surrogate pairs at either output boundary.
    if (isLowSurrogate(entry.output.charCodeAt(start - base))) start++;
    let end = Math.min(start + this.maxReadChars, entry.totalChars);
    if (end < entry.totalChars && isLowSurrogate(entry.output.charCodeAt(end - base))) end--;
    return {
      terminal_id: entry.id, status: entry.status,
      output: entry.output.slice(start - base, end - base),
      nextOffset: end, totalChars: entry.totalChars, truncated: requested < base,
      hasMore: end < entry.totalChars, exitCode: entry.exitCode,
      ...(entry.closeReason ? { closeReason: entry.closeReason } : {}),
    };
  }
}

function positive(value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Terminal limits must be positive integers.");
  return value;
}

function isLowSurrogate(code: number): boolean { return code >= 0xdc00 && code <= 0xdfff; }

type WindowsPty = IPty & {
  _agent?: { _getConsoleProcessList?: () => Promise<number[]>; exitCode?: number };
};

function closeWindowsPty(pty: WindowsPty, children: number[]): void {
  // node-pty 1.1 starts a console query inside kill(), then sends
  // SIGKILL to the shell PID five seconds later if the query failed. By then
  // the PID can belong to another terminal. Substitute only this instance's
  // snapshot for this call, including an empty list after natural exit.
  const agent = pty._agent;
  if (typeof agent?._getConsoleProcessList !== "function" || Object.hasOwn(agent, "_getConsoleProcessList")) return pty.kill();
  const live = agent.exitCode === undefined ? children : [];
  if (!Reflect.set(agent, "_getConsoleProcessList", async () => live)) return pty.kill();
  try { pty.kill(); }
  finally { delete agent._getConsoleProcessList; }
}

function windowsConsoleChildren(pty: WindowsPty, deadline: number): Promise<number[] | undefined> {
  // Query only this console. If node-pty's helper is missing or too slow,
  // close the PTY without signalling any unverified PIDs.
  return new Promise<number[] | undefined>((resolve, reject) => {
    const timeout = Math.floor(deadline - performance.now());
    // Native exit precedes onExit while node-pty drains the output socket.
    if (timeout < 1 || pty._agent?.exitCode !== undefined) return resolve(undefined);
    const shellPid = pty.pid;
    const helper = createRequire(import.meta.url).resolve("node-pty/lib/conpty_console_list_agent.js");
    const agent = spawn(process.execPath, [helper, String(shellPid)], {
      windowsHide: true, timeout, stdio: ["ignore", "ignore", "ignore", "ipc"],
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    });
    agent.once("error", reject);
    agent.once("close", () => resolve(undefined));
    agent.once("message", message => {
      const pids = (message as { consoleProcessList?: unknown } | null)?.consoleProcessList;
      if (!Array.isArray(pids) || !pids.includes(shellPid)) return resolve(undefined);
      resolve(pids.filter(pid => Number.isSafeInteger(pid) && pid > 0 && pid !== shellPid && pid !== agent.pid && pid !== process.pid));
    });
  }).catch(() => undefined);
}

function killDescendants(parentPid: number): void {
  // Snapshot only parent links; never match process names or command strings.
  // Do this before killing/reaping the PTY leader so ownership is still known.
  const result = spawnSync("/bin/ps", ["-axo", "pid=,ppid="], { encoding: "utf8", timeout: 1000, maxBuffer: 2 * 1024 * 1024 });
  if (result.status !== 0) return; // The process-group fallback still runs.
  const children = new Map<number, number[]>();
  for (const line of result.stdout.split("\n")) {
    const match = /^\s*(\d+)\s+(\d+)\s*$/.exec(line);
    if (!match) continue;
    const pid = Number(match[1]), ppid = Number(match[2]);
    children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  }
  const owned = [parentPid];
  for (let i = 0; i < owned.length; i++) owned.push(...(children.get(owned[i]!) ?? []));
  for (const pid of owned.slice(1).reverse()) {
    try { process.kill(pid, "SIGKILL"); } catch { /* Already exited. */ }
  }
}

export function validateTerminalInput(input: TerminalInput): void {
  if (typeof input.command !== "string" || input.command.includes("\0") || input.command.length > 32_000) {
    throw new Error("command must be a string of at most 32000 characters without NUL bytes.");
  }
  if (input.wait_ms !== undefined && (!Number.isSafeInteger(input.wait_ms) || input.wait_ms < 0 || input.wait_ms > 30_000)) {
    throw new Error("wait_ms must be an integer between 0 and 30000; it limits observation, not process lifetime.");
  }
  if (input.offset !== undefined && (!Number.isSafeInteger(input.offset) || input.offset < 0)) {
    throw new Error("offset must be a nonnegative integer.");
  }
  if (!input.terminal_id) {
    if (!input.command.trim() || input.is_input || input.close || input.offset !== undefined) {
      throw new Error("Start with a nonempty command and no terminal_id, is_input, close or offset.");
    }
  } else {
    if (input.lifecycle !== undefined) throw new Error("lifecycle can only be set when opening a terminal.");
    if (input.command && !input.is_input) throw new Error("Use is_input=true to send input to an existing terminal, or command='' to read output.");
    if (input.close && input.command) throw new Error("Closing a terminal requires command=''; input will not be sent.");
  }
}
