import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { connectionTransportKey } from "./registry.js";
import { sshArguments } from "./SshWorkspace.js";
import type { RemoteConnectionProfile } from "./types.js";

export type ForwardedPort = { id: string; remotePort: number; localPort: number; state: "connecting" | "connected" | "reconnecting"; error?: string };
type Forward = ForwardedPort & { profile: RemoteConnectionProfile; child?: ChildProcessWithoutNullStreams; timer?: ReturnType<typeof setTimeout>; failures: number; stopped: boolean };
export function validatePort(value: unknown, allowAutomatic = false): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < (allowAutomatic ? 0 : 1) || value > 65535) throw new Error("Port must be an integer between 1 and 65535.");
  return value;
}
async function availablePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => { const port = (server.address() as { port: number }).port; server.close(error => error ? reject(error) : resolve(port)); });
  });
}
/** Explicit loopback-only forwards. SSH owns encryption/authentication on every platform. */
export class PortForwards {
  private entries = new Map<string, Forward>();
  private pending = 0;
  constructor(private readonly start: typeof spawn = spawn) {}
  list(profile: RemoteConnectionProfile): ForwardedPort[] {
    for (const entry of this.entries.values()) {
      if (entry.profile.id !== profile.id) continue;
      if (connectionTransportKey(entry.profile) !== connectionTransportKey(profile)) {
        this.stopTransport(entry); entry.profile = profile; entry.failures = 0; this.connect(entry);
      }
    }
    return [...this.entries.values()].filter(e => e.profile.id === profile.id).map(({ id, remotePort, localPort, state, error }) => ({ id, remotePort, localPort, state, ...(error ? { error } : {}) }));
  }
  async add(profile: RemoteConnectionProfile, remotePort: number, localPort = 0): Promise<ForwardedPort> {
    validatePort(remotePort); validatePort(localPort, true);
    if (this.entries.size + this.pending >= 16) throw new Error("At most 16 forwarded ports can be active.");
    this.pending++;
    try {
      localPort ||= await availablePort();
      if ([...this.entries.values()].some(e => e.localPort === localPort)) throw new Error("This local port is already forwarded.");
      const entry: Forward = { id: randomUUID(), remotePort, localPort, profile: { ...profile }, state: "connecting", failures: 0, stopped: false };
      this.entries.set(entry.id, entry); this.connect(entry);
      return this.list(profile).find(e => e.id === entry.id)!;
    } finally { this.pending--; }
  }
  remove(connectionId: string, id: string): void {
    const entry = this.entries.get(id);
    if (!entry || entry.profile.id !== connectionId) throw new Error("Forwarded port not found.");
    entry.stopped = true; this.stopTransport(entry); this.entries.delete(id);
  }
  closeConnection(connectionId: string): void { for (const entry of this.entries.values()) if (entry.profile.id === connectionId) this.remove(connectionId, entry.id); }
  dispose(): void { for (const entry of this.entries.values()) this.remove(entry.profile.id, entry.id); }
  private stopTransport(entry: Forward): void {
    clearTimeout(entry.timer); entry.timer = undefined;
    const child = entry.child; entry.child = undefined; child?.stdin.end(); child?.kill();
  }
  private connect(entry: Forward): void {
    if (entry.stopped) return;
    entry.state = entry.failures ? "reconnecting" : "connecting";
    // A remote readiness marker is emitted only after OpenSSH has installed -L.
    // Holding stdin open keeps this bounded SSH session alive without a remote dependency.
    const marker = `PILOTDECK_FORWARD_${randomUUID()}`;
    const child = this.start("ssh", [...sshArguments(entry.profile), "-o", "ExitOnForwardFailure=yes", "-L",
      `127.0.0.1:${entry.localPort}:127.0.0.1:${entry.remotePort}`, entry.profile.host, `printf '${marker}\\n'; cat >/dev/null`], { stdio: "pipe", windowsHide: true }) as ChildProcessWithoutNullStreams;
    entry.child = child;
    let stdout = "", stderr = "", finished = false;
    const fail = (message: string) => {
      if (finished || entry.child !== child || entry.stopped) return;
      finished = true; this.stopTransport(entry);
      entry.error = message; entry.state = "reconnecting";
      entry.timer = setTimeout(() => this.connect(entry), Math.min(30_000, 1000 * 2 ** Math.min(entry.failures++, 5)));
      entry.timer.unref();
    };
    entry.timer = setTimeout(() => fail("SSH port forwarding timed out."), 30_000); entry.timer.unref();
    child.stdout.setEncoding("utf8").on("data", text => {
      stdout = (stdout + text).slice(-4096);
      if (entry.child === child && stdout.includes(marker)) {
        clearTimeout(entry.timer); entry.timer = undefined; entry.state = "connected"; entry.error = undefined; entry.failures = 0;
      }
    });
    child.stderr.setEncoding("utf8").on("data", text => { stderr = (stderr + text).slice(-4096); });
    child.stdin.on("error", () => {});
    child.on("error", error => fail(error.message));
    child.on("close", () => fail(stderr.trim() || "SSH connection closed; retrying."));
  }
}
