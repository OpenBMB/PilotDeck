import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { connect as connectSocket, type Socket } from "node:net";
import { createInterface } from "node:readline";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import type { SessionExecutionHandle, SessionExecutionProvider, TrustedSessionBinding } from "../SessionExecutionProvider.js";
import { SessionExecutionProviderError } from "../SessionExecutionProvider.js";
import type { SandboxedCommand, SandboxPort } from "../../tool/execution-world/SandboxPort.js";
import { createExecutionWorldBundleWithOwner, createNodeExecutionWorldBundle } from "../../tool/execution-world/ExecutionWorldBundle.js";
import { createNodeSubprocessPort } from "../../tool/execution-world/SubprocessPort.js";
import { createDeniedNetworkPort } from "../../tool/execution-world/NetworkPort.js";
import { createRemoteFsPort } from "./RemoteFsPort.js";
import type { ExecutionRpcTransport } from "../../tool/execution-world/ExecutionTransportPort.js";

/** Structural subset of @ai-openshell/sdk. Credentials remain in host composition. */
export interface OpenShellClientPort {
  health(): Promise<unknown>;
  sandbox: {
    create(spec: {
      name: string; image: string; workspace: string;
      policy: {
        version: number;
        filesystem: { includeWorkdir: boolean; readOnly: string[]; readWrite: string[] };
        landlock: { compatibility: string };
        networkPolicies: Record<string, never>;
      };
      rawSpec: { template: { image: string; driverConfig: {
        docker: { mounts: Array<{ type: string; source: string; target: string; read_only: boolean }> };
      } } };
    }): Promise<{ name: string }>;
    waitReady(name: string, timeout: number, options: { workspace: string }): Promise<unknown>;
    delete(name: string, options: { workspace: string }): Promise<{ outcome: string; sandboxId?: string }>;
    waitDeleted(name: string, timeout: number, options: { expectedSandboxId?: string; workspace: string }): Promise<unknown>;
  };
}

export type OpenShellProviderOptions = {
  client: OpenShellClientPort;
  /** Same named gateway and workspace used by client and openshell CLI. */
  gateway: string;
  workspace: string;
  image: string;
  /** Directory on the Docker host, provisioned by the trusted application. */
  executionStorageRoot: string;
  /** Creates private mount sources on the Docker host, not through the guest. */
  provisionStorage(binding: TrustedSessionBinding, paths: readonly string[]): Promise<void>;
  openshellExecutable?: string;
  sshExecutable?: string;
};

const quote = (value: string) => `'${value.replaceAll("'", "'\\''")}'`;
const within = (root: string, value: string) => {
  const child = relative(root, value);
  return child === "" || (!isAbsolute(child) && child !== ".." && !child.startsWith("../"));
};

/** One OpenShell sandbox and SSH control connection per session generation. */
export class OpenShellSessionExecutionProvider implements SessionExecutionProvider {
  readonly id = "openshell";
  readonly contractVersion = 1 as const;
  private closed = false;
  private readonly handles = new Map<string, SessionExecutionHandle>();
  private readonly pending = new Set<Promise<SessionExecutionHandle>>();
  private readonly reserved = new Set<string>();
  private readonly failedCleanup = new Map<string, () => Promise<void>>();
  private disposal?: Promise<void>;
  private readonly processes = createNodeSubprocessPort();

  constructor(private readonly options: OpenShellProviderOptions) {
    if (!isAbsolute(options.executionStorageRoot) || !options.gateway || !options.workspace || !options.image) {
      throw new Error("OpenShell requires a gateway, workspace, image and absolute executionStorageRoot");
    }
  }

  async probe() {
    if (this.closed) return { ready: false, providerId: this.id, reason: "Provider disposed" };
    try {
      await this.options.client.health();
      for (const [executable, args] of [
        [this.options.openshellExecutable ?? "openshell", ["--version"]],
        [this.options.sshExecutable ?? "ssh", ["-V"]],
      ] as const) {
        const result = spawnSync(executable, args, { timeout: 5000, stdio: "ignore" });
        if (result.error || result.status !== 0) throw new Error(`Executable unavailable: ${executable}`);
      }
      return { ready: true, providerId: this.id, capabilities: { filesystemIsolation: true, processIsolation: true } };
    } catch (error) {
      return { ready: false, providerId: this.id, reason: String(error) };
    }
  }

  createSession(input: TrustedSessionBinding): Promise<SessionExecutionHandle> {
    if (this.closed || this.reserved.has(input.sandboxKey)) {
      return Promise.reject(new SessionExecutionProviderError("OpenShell session is closed or already active", "session_conflict"));
    }
    this.reserved.add(input.sandboxKey);
    const pending = this.create(structuredClone(input));
    this.pending.add(pending);
    void pending.then(() => this.pending.delete(pending), () => {
      this.pending.delete(pending);
      if (!this.failedCleanup.has(input.sandboxKey)) this.reserved.delete(input.sandboxKey);
    });
    return pending;
  }

  async recoverSession(name: string): Promise<void> {
    if (!/^pd-[a-f0-9]{16}$/.test(name)) throw new Error("Invalid persisted sandbox name");
    await this.deleteSandbox(name);
  }

  private async deleteSandbox(name: string): Promise<void> {
    let deletion: { outcome: string; sandboxId?: string };
    try {
      deletion = await this.options.client.sandbox.delete(name, { workspace: this.options.workspace });
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "not_found") return;
      throw error;
    }
    if (deletion.outcome === "accepted") {
      if (!deletion.sandboxId) throw new Error("OpenShell deletion omitted sandbox identity");
      await this.options.client.sandbox.waitDeleted(name, 60, { expectedSandboxId: deletion.sandboxId, workspace: this.options.workspace });
    } else if (deletion.outcome !== "completed" && deletion.outcome !== "already_absent") {
      throw new Error(`OpenShell deletion unconfirmed: ${deletion.outcome}`);
    }
  }

  private async create(binding: TrustedSessionBinding): Promise<SessionExecutionHandle> {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(binding.sandboxKey) ||
        !Number.isSafeInteger(binding.generation) || binding.generation < 1) throw new Error("Invalid OpenShell binding");
    const configuration = binding.configuration;
    if (!configuration?.revision?.trim() || !configuration.filesystem) throw new Error("OpenShell requires a resolved session filesystem configuration");
    for (const [key, value] of Object.entries(configuration.env ?? {})) {
      if (!key || /[=\0]/.test(key) || typeof value !== "string" || value.includes("\0")) {
        throw new Error("Invalid OpenShell session environment entry");
      }
    }
    if (binding.policy.network !== "deny") throw new Error("OpenShell network allow requires an explicit egress adapter");
    if (Object.entries(binding.policy).some(([key, value]) => key !== "network" && value !== undefined)) {
      throw new Error("OpenShell resource limits require driver resource admission and are not supported by this adapter");
    }
    const ro = [...configuration.filesystem.readOnly];
    const rw = [...configuration.filesystem.readWrite];
    const privateRoot = join(this.options.executionStorageRoot, binding.sandboxKey);
    for (const path of [...ro, ...rw]) {
      if (!isAbsolute(path) || resolve(path) !== path || path === "/" ||
          ["/workspace", "/home", "/tmp", "/run", "/.openshell", "/usr", "/bin", "/lib", "/lib64", "/etc", "/proc", "/sys", "/dev", this.options.executionStorageRoot]
            .some(root => within(root, path) || within(path, root))) throw new Error(`Unsafe shared mount: ${path}`);
    }
    for (const readOnly of ro) for (const readWrite of rw) {
      if (within(readOnly, readWrite) || within(readWrite, readOnly)) throw new Error("Read-only and read-write scopes overlap");
    }
    const mounts = [
      { source: join(privateRoot, "workspace"), target: "/workspace", read_only: false },
      { source: join(privateRoot, "home"), target: "/home/agent", read_only: false },
      { source: join(privateRoot, "tmp"), target: "/tmp", read_only: false },
      ...ro.map(source => ({ source, target: source, read_only: true })),
      ...rw.map(source => ({ source, target: source, read_only: false })),
    ].map(mount => ({ type: "bind", ...mount }));
    await this.options.provisionStorage(binding, mounts.slice(0, 3).map(mount => mount.source));
    const local = await mkdtemp(join(tmpdir(), "pd-os-"));
    const name = binding.instanceName ?? `pd-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    if (!/^pd-[a-f0-9]{16}$/.test(name)) throw new Error("Invalid sandbox instance name");
    let created = false;
    let master: ChildProcess | undefined;
    let disposeWorld: (() => Promise<void>) | undefined;
    let stopped = false;
    const abort = new AbortController();
    const ssh = this.options.sshExecutable ?? "ssh";
    const configPath = join(local, "ssh_config");
    const control = join(local, "ctl");
    let alias = "";
    const sshArgs = () => ["-F", configPath, "-S", control, "-o", "BatchMode=yes"];
    const cleanup = async () => {
      stopped = true;
      abort.abort();
      // Delete the remote runtime first: killing a local SSH client alone does not confirm remote process termination.
      if (created) { await this.deleteSandbox(name); created = false; }
      try { await disposeWorld?.(); }
      finally {
        master?.kill("SIGTERM");
        if (master && master.exitCode === null && master.signalCode === null) {
          await new Promise<void>(resolveExit => master!.once("close", () => resolveExit()));
        }
        await rm(local, { recursive: true, force: true });
      }
    };
    try {
      created = true;
      await this.options.client.sandbox.create({
        name, image: this.options.image, workspace: this.options.workspace,
        policy: { version: 1, filesystem: { includeWorkdir: false,
          readOnly: ["/usr", "/bin", "/lib", "/lib64", "/etc", ...ro],
          readWrite: ["/workspace", "/home/agent", "/tmp", ...rw] },
          landlock: { compatibility: "hard_requirement" }, networkPolicies: {} },
        rawSpec: { template: { image: this.options.image, driverConfig: { docker: { mounts } } } },
      });
      await this.options.client.sandbox.waitReady(name, 120, { workspace: this.options.workspace });
      const config = await this.processes.executeFile!({
        executable: this.options.openshellExecutable ?? "openshell",
        args: ["-g", this.options.gateway, "--workspace", this.options.workspace, "sandbox", "ssh-config", name],
        cwd: local, env: process.env, timeoutMs: 30_000,
      });
      if (config.exitCode !== 0) throw new Error(`OpenShell ssh-config failed: ${config.stderr}`);
      alias = /^Host ([A-Za-z0-9_.-]+)$/m.exec(config.stdout)?.[1] ?? "";
      if (!alias) throw new Error("OpenShell returned an invalid SSH configuration");
      await writeFile(configPath, config.stdout, { mode: 0o600 });
      master = spawn(ssh, [...sshArgs(), "-M", "-N", "-o", "ExitOnForwardFailure=yes", alias],
        { cwd: local, env: process.env, stdio: ["ignore", "ignore", "pipe"] });
      let masterFailure: Error | undefined;
      master.on("error", error => { masterFailure = error; });
      let stderr = "";
      master.stderr?.on("data", bytes => { stderr = (stderr + String(bytes)).slice(-4096); });
      for (let attempt = 0; ; attempt++) {
        const check = spawnSync(ssh, [...sshArgs(), "-O", "check", alias], { stdio: "ignore", timeout: 1000 });
        if (check.status === 0) break;
        if (masterFailure || master.exitCode !== null || attempt >= 100) throw masterFailure ?? new Error(`OpenShell SSH connection failed: ${stderr}`);
        await new Promise(resolveWait => setTimeout(resolveWait, 100));
      }
      const mappings: Record<string, string> = {
        [binding.storage.workspace]: "/workspace", [binding.storage.home]: "/home/agent", [binding.storage.temp]: "/tmp",
      };
      for (const [key, value] of Object.entries(binding.storage)) {
        if (!(value in mappings)) mappings[value] = within(binding.storage.home, value)
          ? join("/home/agent", relative(binding.storage.home, value)) : `/home/agent/.pilotdeck/${key}`;
      }
      const mapPath = (value: string) => {
        for (const [host, guest] of Object.entries(mappings).sort(([a], [b]) => b.length - a.length)) {
          if (isAbsolute(value) && within(host, value)) return join(guest, relative(host, value));
        }
        return value;
      };
      const prepare = (command: SandboxedCommand, persistent = false): SandboxedCommand => {
        if (stopped || this.closed) throw new Error("OpenShell session is closed");
        const cwd = mapPath(command.cwd);
        if (![...Object.values(mappings), ...ro, ...rw].some(root => within(root, cwd))) throw new Error("Command cwd is outside session scopes");
        const env: Record<string, string> = {};
        for (const [key, value] of Object.entries(command.env)) {
          if (value !== undefined && (!(key in process.env) || ["LANG", "LC_ALL", "TERM", "TZ", "PYTHONPATH"].includes(key))) {
            env[key] = key === "PYTHONPATH" ? value.split(":").map(mapPath).join(":") : mapPath(value);
          }
        }
        Object.assign(env, { HOME: "/home/agent", TMPDIR: "/tmp", PATH: "/home/agent/.local/bin:/usr/local/bin:/usr/bin:/bin",
          PIP_CACHE_DIR: "/home/agent/.cache/pip", NPM_CONFIG_CACHE: "/home/agent/.cache/npm" });
        Object.assign(env, configuration.env);
        let executable = mapPath(command.executable);
        if (executable === command.executable && isAbsolute(executable) && /^(node|rg|python[0-9.]*)$/.test(basename(executable))) executable = basename(executable);
        const payload = Buffer.from(JSON.stringify({ executable, args: command.args.map(mapPath), cwd, env, persistent })).toString("base64");
        const script = `const r=JSON.parse(Buffer.from(process.argv[1],'base64'));const c=require('child_process').spawn(r.executable,r.args,{cwd:r.cwd,env:r.env,stdio:r.persistent?['pipe','inherit','inherit']:'inherit',detached:r.persistent});if(r.persistent){let exited=false;const stop=()=>{if(exited||!c.pid)return;try{process.kill(-c.pid,'SIGTERM')}catch{}setTimeout(()=>{if(!exited)try{process.kill(-c.pid,'SIGKILL')}catch{}},500).unref()};process.stdin.pipe(c.stdin);c.stdin.on('error',()=>{});process.stdin.on('end',stop);process.on('SIGTERM',stop);process.on('SIGHUP',stop);c.on('exit',()=>{exited=true})}c.on('error',e=>{console.error(e.message);process.exit(127)});c.on('exit',(n,s)=>{if(s)process.kill(process.pid,s);else process.exit(n??1)});`;
        return { executable: ssh, args: [...sshArgs(), alias, `exec node -e ${quote(script)} ${quote(payload)}`], cwd: local, env: process.env };
      };
      const sandbox: SandboxPort = { prepare: async request => { request.signal?.throwIfAborted(); return prepare(request); } };
      const native = createNodeExecutionWorldBundle({ projectRoot: binding.storage.workspace, workspaceRoot: binding.storage.workspace,
        sandboxPort: sandbox, forceSandbox: true, executionSignal: abort.signal, backgroundTaskStateDir: join(local, "tasks") });
      disposeWorld = () => native.dispose();
      const roots = Object.fromEntries(Object.entries(mappings).map(([host, guest]) => [guest, host]));
      for (const path of [...ro, ...rw]) roots[path] = path;
      const fs = { ...createRemoteFsPort(sandbox, binding.storage.workspace, roots, abort.signal), remote: true };
      await fs.fileHistoryFs.mkdir(join(binding.storage.home, ".pilotdeck"), { recursive: true });
      const transports = new Map<string, () => Promise<void>>();
      const world = createExecutionWorldBundleWithOwner({
        ...native, fs, network: createDeniedNetworkPort(),
        executionWorkspace: {
          async create(options = {}) {
            options.signal?.throwIfAborted();
            const root = join(binding.storage.temp, `execution_${randomUUID()}`);
            await fs.fileHistoryFs.mkdir(root, { recursive: true });
            return { root, async writeText(path, content) {
              const target = resolve(root, path);
              if (isAbsolute(path) || !within(root, target)) throw new Error("Execution path escapes workspace");
              await fs.writeText(target, content, { allowOverwrite: true });
              return target;
            }, async cleanup() {
              const result = await native.subprocess.executeFile!({ executable: "rm", args: ["-rf", mapPath(root)],
                cwd: binding.storage.workspace, env: {}, timeoutMs: 10_000 });
              if (result.exitCode !== 0) throw new Error("Remote workspace cleanup failed");
            } };
          },
        },
        executionTransport: {
          create() {
            const id = randomUUID();
            return { kind: "uds", socketPath: join(local, id), guestSocketPath: `/tmp/${id}` };
          },
          async connect(transport) {
            if (transport.kind !== "uds" || dirname(transport.socketPath) !== local || !transport.guestSocketPath) throw new Error("Invalid OpenShell RPC transport");
            const script = String.raw`
const net=require('node:net'),rl=require('node:readline');
const sockets=new Map();let id=0;
const send=m=>process.stdout.write(JSON.stringify(m)+'\n');
const server=net.createServer(s=>{const key=++id;sockets.set(key,s);send({id:key,open:true});
s.on('data',b=>send({id:key,data:b.toString('base64')}));
s.on('close',()=>{sockets.delete(key);send({id:key,close:true})});s.on('error',()=>s.destroy());});
rl.createInterface({input:process.stdin}).on('line',l=>{const m=JSON.parse(l),s=sockets.get(m.id);if(m.close)s?.end();else if(m.data)s?.write(Buffer.from(m.data,'base64'));});
process.stdin.on('end',()=>{for(const s of sockets.values())s.destroy();server.close();});
server.listen(process.argv[1],()=>send({ready:true}));`;
            const prepared = prepare({ executable: "node", args: ["-e", script, transport.guestSocketPath],
              cwd: binding.storage.workspace, env: {} });
            const relay = spawn(prepared.executable, prepared.args, { cwd: prepared.cwd, env: prepared.env, stdio: "pipe" });
            const sockets = new Map<number, Socket>();
            const send = (message: object) => { if (!relay.stdin.destroyed) relay.stdin.write(`${JSON.stringify(message)}\n`); };
            const lines = createInterface({ input: relay.stdout });
            relay.stdin.on("error", () => {});
            relay.stderr.resume();
            const close = async () => {
              for (const socket of sockets.values()) socket.destroy();
              relay.stdin.end();
              if (relay.exitCode === null && relay.signalCode === null) {
                const timer = setTimeout(() => relay.kill("SIGKILL"), 2000);
                await new Promise<void>(resolveExit => relay.once("close", () => resolveExit()));
                clearTimeout(timer);
              }
              lines.close();
            };
            transports.set(transport.socketPath, close);
            await new Promise<void>((resolveReady, reject) => {
              const timer = setTimeout(() => reject(new Error("OpenShell RPC relay readiness timed out")), 10_000);
              const fail = (error: Error) => { clearTimeout(timer); reject(error); };
              relay.once("error", fail);
              relay.once("close", () => fail(new Error("OpenShell RPC relay closed")));
              lines.on("line", line => {
                try {
                  const message = JSON.parse(line) as { id: number; ready?: boolean; open?: boolean; close?: boolean; data?: string };
                  if (message.ready) { clearTimeout(timer); resolveReady(); return; }
                  if (message.open) {
                    const socket = connectSocket(transport.socketPath);
                    sockets.set(message.id, socket);
                    socket.on("data", data => send({ id: message.id, data: data.toString("base64") }));
                    socket.on("error", () => socket.destroy());
                    socket.on("close", () => { sockets.delete(message.id); send({ id: message.id, close: true }); });
                  } else if (message.close) sockets.get(message.id)?.end();
                  else if (message.data) sockets.get(message.id)?.write(Buffer.from(message.data, "base64"));
                } catch (error) { fail(error instanceof Error ? error : new Error(String(error))); relay.kill(); }
              });
            });
            return transport;
          },
          async cleanup(transport) {
            const active = transports.get(transport.kind === "uds" ? transport.socketPath : "");
            if (active) await active();
            if (transport.kind === "uds") transports.delete(transport.socketPath);
            if (transport.kind === "uds" && dirname(transport.socketPath) === local) await rm(transport.socketPath, { force: true });
          },
        },
      }, async () => {
        await Promise.all([...transports.values()].map(close => close()));
        transports.clear();
        await native.dispose();
      });
      disposeWorld = () => world.dispose();
      let disposal: Promise<void> | undefined;
      const stop = () => disposal ??= cleanup().then(() => {
        this.handles.delete(binding.sandboxKey);
        this.reserved.delete(binding.sandboxKey);
      }).catch(error => {
        disposal = undefined;
        throw error;
      });
      const handle: SessionExecutionHandle = { sandboxKey: binding.sandboxKey, generation: binding.generation,
        guestCwd: "/workspace", hostWorkspaceRoot: binding.storage.workspace,
        hostStorageRoot: dirname(binding.storage.workspace), toolPolicy: configuration.tools,
        additionalWorkingDirectories: [...ro, ...rw],
        prepareSubprocess: async command => prepare(command, true), world, stop, dispose: stop };
      if (this.closed) { await stop(); throw new Error("OpenShell provider closed during creation"); }
      this.handles.set(binding.sandboxKey, handle);
      return handle;
    } catch (error) {
      try { await cleanup(); }
      catch (cleanupError) {
        this.failedCleanup.set(binding.sandboxKey, cleanup);
        throw new AggregateError([error, cleanupError], "OpenShell creation and cleanup failed");
      }
      throw error;
    }
  }

  dispose(): Promise<void> {
    this.closed = true;
    return this.disposal ??= (async () => {
      await Promise.allSettled([...this.pending]);
      const results = await Promise.allSettled([
        ...[...this.handles.values()].map(handle => handle.dispose()),
        ...[...this.failedCleanup.entries()].map(async ([key, cleanup]) => {
          await cleanup();
          this.failedCleanup.delete(key);
          this.reserved.delete(key);
        }),
      ]);
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
      if (failures.length) throw new AggregateError(failures.map(result => result.reason), "OpenShell disposal failed");
    })().catch(error => {
      this.disposal = undefined;
      throw error;
    });
  }
}
