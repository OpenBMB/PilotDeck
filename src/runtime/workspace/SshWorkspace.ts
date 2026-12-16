import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { awaitWithAbort } from "../abort.js";
import { connectionTransportKey, readConnection, readRemoteProject, saveConnection, validateConnection, withConnectionMutation } from "./registry.js";
import type { ProcessObservation, ProcessOutputObservation, RemoteConnectionProfile, WorkspaceEntry, WorkspaceFile, WorkspaceProvider } from "./types.js";

type Hello = { protocol: number; epoch: string; platform: string; arch: string; home: string; capabilities: string[] };
type RequestOptions = { reconcileSpawn?: boolean; operationId?: string; timeoutMs?: number; signal?: AbortSignal };
const bulkMethods = new Set(["fs.read", "fs.write", "fs.list", "fs.checkpoint", "fs.scan", "fs.search", "fs.fingerprint"]);
// Instruction replies have a small independent budget. Do not queue them behind bulk files.
const abortable = new Set(["fs.instructions", "fs.read", "fs.list", "fs.checkpoint", "fs.scan", "fs.search", "fs.fingerprint",
  "fs.watch", "fs.stat", "fs.lstat", "process.read", "process.output", "process.list", "process.tasks"]);

type Pending = { method: string; resolve(value: any): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> };
export class RemoteOperationError extends Error {
  constructor(message: string, public readonly operationId?: string, public readonly uncertainMethod?: string) { super(message); this.name = "RemoteOperationError"; }
}
export function sshArguments(profile: RemoteConnectionProfile): string[] {
  return ["-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=3",
    ...(profile.port ? ["-p", String(profile.port)] : []), ...(profile.identityFile ? ["-i", profile.identityFile] : [])];
}
export type ConnectionStatus = { state: "disconnected" | "connecting" | "connected"; error?: string; epoch?: string };

/** An authenticated control stream with an independent bulk peer. Losing either leaves remote PTYs intact. */
export class SshConnection {
  private child?: ChildProcessWithoutNullStreams;
  private connecting?: Promise<Hello>;
  private hello?: Hello;
  private pending = new Map<string, Pending>();
  private chunks: Buffer[] = [];
  private buffered = 0;
  private bulk?: SshConnection;
  private command?: string;
  private generation = 0;
  private setup?: ChildProcessWithoutNullStreams;
  private stderr = "";
  private disposed = false;
  private users = 0;
  private retireCallback?: () => void;
  private status: ConnectionStatus = { state: "disconnected" };
  getStatus(): ConnectionStatus { return { ...this.status }; }
  /** Long-lived owners pin a transport until their work and checkpoint leases settle. */
  retain(): () => void {
    if (this.disposed) throw new Error("SSH connection was disposed.");
    this.users++;
    let released = false;
    return () => { if (!released) { released = true; this.users--; this.finishRetirement(); } };
  }
  retire(callback: () => void): void { this.retireCallback = callback; this.finishRetirement(); }
  cancelRetirement(): void { this.retireCallback = undefined; }
  private finishRetirement(): void {
    if (!this.retireCallback || this.users || this.connecting || this.pending.size) return;
    const callback = this.retireCallback; this.retireCallback = undefined;
    this.dispose(); callback();
  }
  constructor(readonly profile: RemoteConnectionProfile, private readonly workerDirectory?: string, private readonly serverDirectory?: string) {
    validateConnection(profile);
    if (serverDirectory && (!serverDirectory.startsWith("/") || /[\0\r\n]/.test(serverDirectory))) throw new Error("Worker server directory must be absolute.");
  }
  private sshArgs(command: string) {
    return [...sshArguments(this.profile), "-o", "ClearAllForwardings=yes", this.profile.host, command];
  }
  private async short(command: string, input?: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn("ssh", this.sshArgs(command), { stdio: "pipe", windowsHide: true });
      this.setup = child;
      child.once("close", () => { if (this.setup === child) this.setup = undefined; });
      let out = "", error = ""; const timer = setTimeout(() => { child.kill(); reject(new Error("SSH setup timed out.")); }, 60_000);
      child.stdout.setEncoding("utf8").on("data", text => { out = (out + text).slice(-64_000); });
      child.stderr.setEncoding("utf8").on("data", text => { error = (error + text).slice(-8_000); });
      child.on("error", e => { clearTimeout(timer); reject(e); });
      child.on("close", code => { clearTimeout(timer); code === 0 ? resolve(out.trim()) : reject(new Error(`SSH setup failed: ${error || `exit ${code}`}`)); });
      child.stdin.on("error", () => {}); child.stdin.end(input);
    });
  }
  private async install(): Promise<string> {
    let directory = this.workerDirectory ?? process.env.PILOTDECK_WORKER_DIR;
    if (!directory) {
      for (const levels of ["../../../", "../../../../"]) {
        const candidate = resolve(dirname(fileURLToPath(import.meta.url)), levels, "resources/remote-worker");
        if (await access(join(candidate, "manifest.json")).then(() => true, () => false)) { directory = candidate; break; }
      }
    }
    if (!directory) throw new Error("Remote worker assets are missing. Run pnpm build:remote-worker before using SSH workspaces.");
    const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
    const server = this.serverDirectory ? "'" + this.serverDirectory.replace(/'/g, "'\"'\"'") + "'" : '"$HOME/.pilotdeck-server"';
    // Probe the platform and installed digest in one authenticated round trip.
    const probe = (arch: string) => {
      const sha = manifest[`linux-${arch}`]?.sha256;
      if (typeof sha !== 'string' || !/^[a-f0-9]{64}$/.test(sha)) return 'printf missing';
      const file = `${server}/bin/${sha}/pilotdeck-worker`;
      return `test -x ${file} && test "$(sha256sum ${file} | cut -d ' ' -f 1)" = "${sha}" && printf ready || printf missing`;
    };
    const output = await this.short(`platform=$(uname -sm); printf '\nPILOTDECK_PLATFORM=%s\n' "$platform"; ` +
      `case "$platform" in 'Linux x86_64') ${probe("x64")} ;; 'Linux aarch64') ${probe("arm64")} ;; *) printf unsupported ;; esac`);
    const [platform, present] = output.split("PILOTDECK_PLATFORM=").at(-1)!.trim().split(/\r?\n/);
    const arch = platform === "Linux x86_64" ? "x64" : platform === "Linux aarch64" ? "arm64" : undefined;
    if (!arch) throw new Error(`Remote workspaces require Linux x64 or ARM64; received ${platform}.`);
    const asset = manifest[`linux-${arch}`];
    if (!asset || !/^[a-f0-9]{64}$/.test(asset.sha256) || !/^[a-zA-Z0-9_.-]+$/.test(asset.file)) throw new Error(`Missing verified Linux ${arch} worker. Build or install the remote-worker release assets.`);
    const bytes = await readFile(join(directory, asset.file));
    if (createHash("sha256").update(bytes).digest("hex") !== asset.sha256) throw new Error("Worker checksum mismatch.");
    const bin = `${server}/bin/${asset.sha256}`, executable = `${bin}/pilotdeck-worker`;
    if (present !== "ready") {
      const temporary = `${executable}.${randomUUID()}.tmp`;
      await this.short(`umask 077; mkdir -p ${bin} && cat > ${temporary} && test "$(sha256sum ${temporary} | cut -d ' ' -f 1)" = "${asset.sha256}" && chmod 700 ${temporary} && mv ${temporary} ${executable}`, bytes);
    }
    return `${executable} connect ${server} ${asset.sha256}`;
  }
  preconnect(): void {
    // Never consume a worker epoch change on behalf of an established session.
    if (this.disposed || this.retireCallback || (this.hello && !this.child)) return;
    void this.connectProject().catch(() => {});
  }
  /** Only selected projects and Gateway sessions need a speculative file stream.
   * The first file RPC joins the handshake and still checks the Worker epoch.
   * Never reconnect an established stream or hold up control RPCs here. */
  async connectProject(signal?: AbortSignal): Promise<Hello> {
    // Only this caller stops waiting. Other sessions share the handshake.
    const hello = await awaitWithAbort(signal, () => this.connect());
    const files = this.bulk;
    if (files && !files.hello && !files.connecting && !this.retireCallback) {
      void files.connect().catch(() => {});
    }
    return hello;
  }
  async connect(): Promise<Hello> {
    if (this.disposed) throw new Error("SSH connection was disposed.");
    if (this.connecting) return this.connecting;
    if (this.child && this.hello) return this.hello;
    this.status = { state: "connecting" };
    const generation = this.generation;
    this.connecting = (async () => {
      const command = this.command ?? await this.install();
      if (generation !== this.generation) throw new Error("SSH disconnected during setup.");
      if (this.disposed) throw new Error("SSH connection was disposed.");
      const child = spawn("ssh", this.sshArgs(command), { stdio: "pipe", windowsHide: true });
      this.child = child; this.chunks = []; this.buffered = 0; this.stderr = "";
      child.stdout.on("data", b => { if (this.child === child) this.receive(b); });
      child.stderr.setEncoding("utf8").on("data", text => {
        if (this.child === child) this.stderr = (this.stderr + text).slice(-8000);
      });
      child.on("error", e => this.lost(child, e.message)); child.on("close", () => this.lost(child, this.stderr || "SSH disconnected"));
      child.stdin.on("error", () => {});
      const previous = this.hello?.epoch;
      let hello: Hello;
      try { hello = await this.send<Hello>("hello", {}, randomUUID(), undefined); }
      catch (error) { if (this.child === child) this.disconnect(); throw error; }
      if (this.child !== child || this.generation !== generation) throw new Error("SSH disconnected during handshake.");
      if (hello.protocol !== 1 || hello.platform !== "linux") { this.disconnect(); throw new Error("Unsupported remote worker protocol or platform."); }
      this.hello = hello;
      if (!this.command) {
        // The second OpenSSH process uses the same verified binary. Keep large
        // filesystem frames out of the command, cancellation and watch stream.
        this.bulk = new SshConnection(this.profile, this.workerDirectory, this.serverDirectory);
        this.bulk.command = command;
      }
      this.status = { state: "connected", epoch: hello.epoch };
      if (previous && previous !== hello.epoch) throw new RemoteOperationError("WORKER_RESTARTED: Previous process IDs are no longer valid; unfinished operations must be reconciled.");
      return hello;
    })().catch(error => {
      if (!this.child) this.status = { state: "disconnected", error: String(error.message ?? error) };
      throw error;
    }).finally(() => { this.connecting = undefined; this.finishRetirement(); });
    return this.connecting;
  }
  async call<T = any>(method: string, params: Record<string, unknown>, options: RequestOptions = {}): Promise<T> {
    const release = this.retain();
    try {
      const { signal } = options;
      signal?.throwIfAborted();
      const hello = await awaitWithAbort(signal, () => this.connect());
      const lane = bulkMethods.has(method) && this.bulk ? this.bulk : this;
      if (lane !== this) {
        const dataHello = await awaitWithAbort(signal, () => lane.connect());
        if (dataHello.epoch !== hello.epoch) {
          if (this.bulk === lane) this.disconnect();
          throw new RemoteOperationError("WORKER_RESTARTED: SSH streams refer to different workers. Reconcile before continuing.");
        }
      }
      signal?.throwIfAborted();
      return await lane.send<T>(method, params, options.operationId ?? randomUUID(), hello.epoch, options.timeoutMs,
        abortable.has(method) || (method === "process.spawn" && options.reconcileSpawn) ? signal : undefined);
    } finally { release(); }
  }
  private send<T>(method: string, params: unknown, id: string, epoch?: string, timeoutMs = 45_000, signal?: AbortSignal): Promise<T> {
    const child = this.child;
    if (!child) return Promise.reject(new Error("SSH disconnected."));
    if (this.pending.has(id)) return Promise.reject(new Error("Operation already in flight."));
    const frame = JSON.stringify({ id, method, params, epoch }) + "\n";
    if (this.pending.size >= 64 || Buffer.byteLength(frame) > 15 * 1024 * 1024 || child.stdin.writableLength > 16 * 1024 * 1024) {
      return Promise.reject(new RemoteOperationError("SSH request or queue limit exceeded before dispatch.", id));
    }
    return new Promise((resolve, reject) => {
      const cancel = () => {
        this.pending.delete(id);
        clearTimeout(timer);
        // A sent spawn may already own a writer. The tool retains its lease
        // and reconciles this ID even if the original reply never arrives.
        reject(method === "process.spawn"
          ? new RemoteOperationError("Cancelled during remote process startup.", id, method)
          : signal?.reason);
        if (this.command && !this.pending.size && this.child === child) this.disconnect();
      };
      const timer = setTimeout(() => {
        if (this.child !== child) return;
        // A slow recursive watch may time out while the Worker still serves
        // unrelated calls. Discard its late reply without tearing down their SSH streams.
        if (method === "fs.watch" && (this.bulk?.pending.size || this.bulk?.connecting ||
          [...this.pending.values()].some(request => request.method !== "fs.watch"))) {
          const watch = this.pending.get(id);
          this.pending.delete(id);
          watch?.reject(new RemoteOperationError("Remote watch timed out.", id));
          return;
        }
        this.lost(child, "Remote response timed out. The operation may have completed");
        child.kill();
      }, timeoutMs);
      const cleanup = () => signal?.removeEventListener("abort", cancel);
      this.pending.set(id, { method, timer, resolve: value => { cleanup(); resolve(value); }, reject: error => { cleanup(); reject(error); } });
      signal?.addEventListener("abort", cancel, { once: true });
      child.stdin.write(frame, error => {
        if (error && this.child === child) { this.lost(child, error.message); child.kill(); }
      });
    });
  }
  private receive(chunk: Buffer) {
    // Scan each byte once, concatenate only a completed line. A multi-MiB
    // response can arrive as thousands of small fragments on a slow link.
    while (chunk.length) {
      const end = chunk.indexOf(10);
      const part = end < 0 ? chunk : chunk.subarray(0, end);
      this.buffered += part.length;
      if (this.buffered > 16 * 1024 * 1024) { this.disconnect(); return; }
      this.chunks.push(part);
      if (end < 0) return;
      const line = Buffer.concat(this.chunks, this.buffered);
      this.chunks = []; this.buffered = 0;
      chunk = chunk.subarray(end + 1);
      try {
        const response = JSON.parse(line.toString("utf8")); const pending = this.pending.get(response.id);
        if (!pending) continue;
        this.pending.delete(response.id); clearTimeout(pending.timer);
        if (response.error) pending.reject(new RemoteOperationError(String(response.error.message), response.id)); else pending.resolve(response.result);
      } catch { this.disconnect(); break; }
    }
  }
  private lost(child: ChildProcessWithoutNullStreams, reason: string) {
    if (this.child !== child) return;
    this.child = undefined;
    this.chunks = []; this.buffered = 0;
    this.bulk?.dispose(); this.bulk = undefined;
    this.status = { state: "disconnected", error: reason };
    for (const [id, pending] of this.pending) { clearTimeout(pending.timer); pending.reject(new RemoteOperationError(`${reason}. Operation status may be unknown; do not blindly repeat it.`, id, pending.method)); }
    this.pending.clear();
    this.finishRetirement();
  }
  disconnect() { this.generation++; this.setup?.kill(); const child = this.child; if (child) { this.lost(child, "SSH disconnected"); child.kill(); } }
  dispose() { this.disposed = true; this.disconnect(); }
}

export class SshWorkspace implements WorkspaceProvider {
  readonly location: { kind: "ssh"; connectionId: string; rootPath: string };
  constructor(readonly connection: SshConnection, rootPath: string) { this.location = { kind: "ssh", connectionId: connection.profile.id, rootPath }; }
  call<T = any>(method: string, params: Record<string, unknown> = {}, options?: RequestOptions) { return this.connection.call<T>(method, { ...params, root: this.location.rootPath }, options); }
  async list(path = ".", signal?: AbortSignal): Promise<WorkspaceEntry[]> { return (await this.call("fs.list", { path }, { signal })).entries; }
  async read(path: string, signal?: AbortSignal): Promise<WorkspaceFile> { const r = await this.call("fs.read", { path }, { signal }); return { bytes: Buffer.from(r.data, "base64"), version: r.version }; }
  async write(path: string, bytes: Buffer, expectedVersion: string | null, signal?: AbortSignal): Promise<{ version: string }> { return this.call("fs.write", { path, data: bytes.toString("base64"), expectedVersion }, { signal }); }
  async mkdir(path: string, signal?: AbortSignal): Promise<string> { return (await this.call("fs.mkdir", { path }, { signal })).path; }
  stat(path: string, signal?: AbortSignal): Promise<Omit<WorkspaceEntry, "name">> { return this.call("fs.stat", { path }, { signal }); }
  async spawn(owner: string, command: string, pty = false, timeoutMs?: number, signal?: AbortSignal, taskProject?: string, reconcileSpawn = false) {
    return this.call<{ processId: string }>("process.spawn", { owner, command, pty, timeoutMs,
      ...(taskProject ? { task: true, project: taskProject } : {}) }, { signal, reconcileSpawn });
  }
  observe(owner: string, processId: string, stdoutOffset = 0, stderrOffset = 0, waitMs = 1000, signal?: AbortSignal) { return this.call<ProcessObservation>("process.read", { owner, processId, stdoutOffset, stderrOffset, waitMs }, { signal }); }
  observeOutput(owner: string, processId: string, offset: number, maxBytes: number, waitMs = 0, waitForExit = false, signal?: AbortSignal) {
    return this.call<ProcessOutputObservation>("process.output", { owner, processId, offset, maxBytes, waitMs, waitForExit }, { signal });
  }
  close(owner: string, processId: string) { return this.call("process.close", { owner, processId }); }
  async run(owner: string, command: string, options: { timeoutMs?: number; signal?: AbortSignal; onSpawn?: (processId: string) => void; onCancel?: (processId: string) => void } = {}) {
    if (options.signal?.aborted) throw new Error("Command cancelled before dispatch.");
    const { processId } = await this.spawn(owner, command, false, options.timeoutMs ?? 30_000, options.signal, undefined, !!options.onCancel);
    options.onSpawn?.(processId);
    const cancel = () => {
      if (options.onCancel) options.onCancel(processId);
      else void this.close(owner, processId).catch(() => {});
    };
    options.signal?.addEventListener("abort", cancel, { once: true });
    if (options.signal?.aborted) cancel();
    let stdout = Buffer.alloc(0), stderr = Buffer.alloc(0), out = 0, error = 0, truncated = false;
    try {
      for (;;) {
        const result = await this.observe(owner, processId, out, error, 1000, options.onSpawn ? options.signal : undefined); out = result.stdout.nextOffset; error = result.stderr.nextOffset;
        truncated ||= result.stdout.truncated || result.stderr.truncated || stdout.length + Buffer.from(result.stdout.data, "base64").length > 256_000 || stderr.length + Buffer.from(result.stderr.data, "base64").length > 256_000;
        stdout = Buffer.concat([stdout, Buffer.from(result.stdout.data, "base64")]).subarray(-256_000);
        stderr = Buffer.concat([stderr, Buffer.from(result.stderr.data, "base64")]).subarray(-256_000);
        if (result.status === "exited" && !result.stdout.hasMore && !result.stderr.hasMore) return { processId, truncated, exitCode: result.exitCode, stdout: stdout.toString("utf8"), stderr: stderr.toString("utf8") };
      }
    } finally { options.signal?.removeEventListener("abort", cancel); }
  }
}
const connections = new Map<string, SshConnection>();
// Web and Gateway live in separate processes. A successful reconnect changes
// their session cache key, without changing the identity of port forwards.
const sessionKey = (profile: RemoteConnectionProfile) => JSON.stringify([connectionTransportKey(profile), profile.sessionRevision]);
const cacheKey = (home: string, profile: RemoteConnectionProfile) => JSON.stringify([resolve(home), profile.id, sessionKey(profile)]);

export async function reconnectProject(pilotHome: string, id: string, rootPath: string): Promise<void> {
  await withConnectionMutation(pilotHome, id, async () => {
    const profile = { ...readConnection(pilotHome, id), sessionRevision: randomUUID() };
    const next = new SshConnection(profile);
    try {
      const root = await new SshWorkspace(next, rootPath).stat(".", AbortSignal.timeout(30_000));
      if (root.type !== "directory") throw new Error("Remote project is unavailable.");
      await saveConnection(pilotHome, profile, profile.sessionRevision);
    } catch (error) {
      next.dispose();
      throw error;
    }
    connections.set(cacheKey(pilotHome, profile), next);
    // Retire obsolete streams only after their current owners release them.
    connectionFor(pilotHome, id);
  });
}

export function connectionFor(pilotHome: string, id: string): SshConnection {
  const profile = readConnection(pilotHome, id); const key = cacheKey(pilotHome, profile);
  let connection = connections.get(key); if (!connection) { connection = new SshConnection(profile); connections.set(key, connection); }
  connection.profile.name = profile.name;
  connection.cancelRetirement();
  for (const [oldKey, old] of connections) {
    const [home, connectionId] = JSON.parse(oldKey);
    if (oldKey !== key && home === resolve(pilotHome) && connectionId === id) old.retire(() => connections.delete(oldKey));
  }
  return connection;
}
export function disposeConnections(pilotHome: string, id: string): void {
  for (const [key, connection] of connections) {
    const [home, connectionId] = JSON.parse(key);
    if (home === resolve(pilotHome) && connectionId === id) { connection.dispose(); connections.delete(key); }
  }
}
const projectConnections = new Map<string, { home: string; id: string; transport: string }>();
/** Detect edits between turns. Existing owners keep their transport through completion. */
export function changedRemoteProjects(pilotHome: string, canRefresh: (projectKey: string) => boolean = () => true): string[] {
  const changed: string[] = [];
  for (const [projectKey, previous] of projectConnections) {
    if (previous.home !== resolve(pilotHome)) continue;
    let transport: string;
    try { transport = sessionKey(readConnection(pilotHome, previous.id)); }
    catch { transport = "missing"; }
    if (transport !== previous.transport && canRefresh(projectKey)) { previous.transport = transport; changed.push(projectKey); }
  }
  return changed;
}
export function remoteWorkspaceFor(projectKey: string, pilotHome: string): SshWorkspace | undefined {
  const project = readRemoteProject(projectKey, pilotHome);
  if (!project) return undefined;
  const connection = connectionFor(pilotHome, project.location.connectionId);
  if (!projectConnections.has(projectKey)) projectConnections.set(projectKey, { home: resolve(pilotHome), id: project.location.connectionId, transport: sessionKey(connection.profile) });
  return new SshWorkspace(connection, project.location.rootPath);
}
