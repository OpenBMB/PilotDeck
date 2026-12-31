import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, realpath, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createConnection, type Socket } from "node:net";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";

const binary = process.env.PILOTDECK_TEST_WORKER_BINARY ?? resolve("packages/remote-worker/target/release/pilotdeck-worker");
const generation = "a".repeat(64);
class Client {
  socket!: Socket; epoch?: string; buffer = "";
  pending = new Map<string, { resolve(value: any): void; reject(error: Error): void }>();
  static async open(socket: string) { const c = new Client(); c.socket = createConnection(socket); await new Promise<void>((resolve, reject) => { c.socket.once("connect", resolve); c.socket.once("error", reject); }); c.socket.on("data", b => {
    c.buffer += b; for (;;) { const end = c.buffer.indexOf("\n"); if (end < 0) break; const message = JSON.parse(c.buffer.slice(0, end)); c.buffer = c.buffer.slice(end + 1); const p = c.pending.get(message.id); c.pending.delete(message.id); if (message.error) p?.reject(new Error(message.error.message)); else p?.resolve(message.result); }
  }); c.socket.on("close", () => { for (const p of c.pending.values()) p.reject(new Error("Test worker disconnected")); c.pending.clear(); }); c.epoch = (await c.call("hello")).epoch; return c; }
  call(method: string, params: unknown = {}, id = randomUUID()): Promise<any> { return new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, 5000); this.pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(new Error(`${method}: ${error.message}`)); } }); this.socket.write(JSON.stringify({ method, params, id, epoch: this.epoch }) + "\n"); }); }
  close() { this.socket.destroy(); }
}
test("native worker scopes files, rejects stale writes, deduplicates mutations and retains owned PTYs across reconnect", { skip: !existsSync(binary), timeout: 30_000 }, async () => {
  const temporary = await mkdtemp("/tmp/pdw-"); const root = join(temporary, "project"), server = join(temporary, "worker"), state = join(server, "run", generation.slice(0, 20));
  await mkdir(root); await writeFile(join(temporary, "outside"), "private"); await symlink(join(temporary, "outside"), join(root, "escape"));
  const worker = spawn(binary, ["serve", server, generation], { stdio: "ignore" });
  const clients: Client[] = []; let first: Client | undefined; const ids: string[] = []; const owner = "project:session-a";
  try {
    for (let n = 0; n < 100; n++) { try { first = await Client.open(join(state, "worker.sock")); break; } catch { await new Promise(r => setTimeout(r, 20)); } }
    assert.ok(first); clients.push(first);
    await symlink(".", join(root, "self"));
    const canonicalRoot = await realpath(root);
    for (const path of ["/", "/."]) assert.equal((await first.call("fs.realpath", { root: "/", path })).path, "/");
    for (const path of [".", canonicalRoot, "self"]) assert.equal((await first.call("fs.realpath", { root, path })).path, canonicalRoot);
    await assert.rejects(first.call("fs.realpath", { root, path: "escape" }), /escape|permitted|outside/i);
    await assert.rejects(first.call("fs.read", { root, path: "escape" }), /escape|permitted|outside/i);
    await assert.rejects(first.call("fs.read", { root, path: "../outside" }), /outside/);
    await symlink("escape", join(root, "PILOTDECK.md"));
    await assert.rejects(first.call("fs.instructions", { root }), /escape|permitted|outside/i);
    await rm(join(root, "PILOTDECK.md"));
    const folder = { root, path: "new folder", exclusive: true };
    const createId = randomUUID();
    assert.deepEqual(await first.call("fs.mkdir", folder, createId), { created: true });
    assert.deepEqual(await first.call("fs.mkdir", folder, createId), { created: true });
    assert.deepEqual(await first.call("fs.mkdir", folder), { created: false });
    await assert.rejects(first.call("fs.mkdir", { ...folder, path: "missing/sub" }));
    await first.call("fs.mkdir", { root, path: "new folder/sub" });
    assert.ok((await stat(join(root, "new folder/sub"))).isDirectory());
    await rm(join(root, "new folder"), { recursive: true });
    const operation = randomUUID(), params = { root, path: "hello.txt", data: Buffer.from("one").toString("base64"), expectedVersion: null };
    const written = await first.call("fs.write", params, operation);
    assert.deepEqual(await first.call("fs.write", params, operation), written);
    await assert.rejects(first.call("fs.write", { ...params, data: "dHdv" }, operation), /different arguments/);
    await writeFile(join(root, "hello.txt"), "external");
    await assert.rejects(first.call("fs.write", { ...params, expectedVersion: written.version }), /FILE_CONFLICT/);
    assert.equal(await readFile(join(root, "hello.txt"), "utf8"), "external");
    const cancelled = randomUUID();
    const writer = await first.call("process.spawn", { root, owner, command: "exec sleep 60" }, cancelled);
    ids.push(writer.processId);
    assert.deepEqual(await first.call("process.reconcileSpawn", { owner: "other", operationId: cancelled, stop: true }), { processId: null });
    assert.equal((await first.call("process.read", { ...writer, owner })).status, "running");
    assert.deepEqual(await first.call("process.reconcileSpawn", { owner, operationId: cancelled, stop: true }), writer);
    assert.equal((await first.call("process.read", { ...writer, owner, waitMs: 3000 })).status, "exited");
    const late = randomUUID();
    assert.deepEqual(await first.call("process.reconcileSpawn", { owner, operationId: late, stop: true }), { processId: null });
    await assert.rejects(first.call("process.spawn", { owner, root, command: "echo unexpected" }, late), /OPERATION_EXPIRED/);
    const spawnId = randomUUID();
    const process = await first.call("process.spawn", { root, owner, command: "printf begin; sleep 0.2; printf end", timeoutMs: 3000 }, spawnId); ids.push(process.processId);
    assert.deepEqual(await first.call("process.reconcileSpawn", { owner, operationId: spawnId }), process);
    assert.deepEqual(await first.call("process.reconcileSpawn", { owner: "other", operationId: spawnId }), { processId: null });
    let text = "", offset = 0;
    for (;;) { const result = await first.call("process.read", { owner, processId: process.processId, stdoutOffset: offset, waitMs: 1000 }); text += Buffer.from(result.stdout.data, "base64").toString(); offset = result.stdout.nextOffset; if (result.status === "exited" && !result.stdout.hasMore) { assert.equal(result.exitCode, 0); break; } }
    assert.equal(text, "beginend");
    const pty = await first.call("process.spawn", { root, owner, command: "bash --noprofile --norc -i", pty: true }); ids.push(pty.processId);
    await first.call("process.input", { owner, processId: pty.processId, data: Buffer.from("stty -echo\nexport PD_TEST_VALUE=kept\ncd /tmp\nprintf '\\nREADY:%s:%s\\n' \"$$\" \"$PD_TEST_VALUE\"\n").toString("base64") });
    text = ""; offset = 0;
    for (let n = 0; n < 20 && !/READY:\d+:kept/.test(text); n++) { const result = await first.call("process.read", { owner, processId: pty.processId, stdoutOffset: offset, waitMs: 500 }); offset = result.stdout.nextOffset; text += Buffer.from(result.stdout.data, "base64").toString(); }
    const pid = /READY:(\d+):kept/.exec(text)?.[1]; assert.ok(pid, text);
    first.close(); const next = await Client.open(join(state, "worker.sock")); clients.push(next);
    assert.equal(next.epoch, first.epoch);
    await assert.rejects(next.call("process.input", { owner: "other-session", processId: pty.processId, data: "Cg==" }), /belong/);
    await next.call("process.input", { owner, processId: pty.processId, data: Buffer.from("printf '\\nAGAIN:%s:%s:%s\\n' \"$$\" \"$PD_TEST_VALUE\" \"$PWD\"\n").toString("base64") });
    text = "";
    for (let n = 0; n < 20 && !text.includes(`AGAIN:${pid}:kept:/tmp`); n++) { const result = await next.call("process.read", { owner, processId: pty.processId, stdoutOffset: offset, waitMs: 500 }); offset = result.stdout.nextOffset; text += Buffer.from(result.stdout.data, "base64").toString(); }
    assert.ok(text.includes(`AGAIN:${pid}:kept:/tmp`), text);
    await next.call("process.close", { owner, processId: pty.processId });
    await next.call("process.read", { owner, processId: pty.processId, stdoutOffset: offset, waitMs: 1000 });
    await assert.rejects(next.call("process.input", { owner, processId: pty.processId, data: "Cg==" }), /EXITED/);
  } finally {
    const live = clients.at(-1); if (live && !live.socket.destroyed) for (const id of ids) await live.call("process.close", { owner, processId: id }).catch(() => {});
    clients.forEach(c => c.close()); worker.kill("SIGTERM"); await new Promise<void>(r => worker.once("exit", () => r())); await rm(temporary, { recursive: true, force: true });
  }
});


test("stdio proxy uses separate runtime/log directories and flushes responses while stdin remains open", { skip: !existsSync(binary), timeout: 10_000 }, async t => {
  const server = await mkdtemp("/tmp/pdproxy-"), state = join(server, "run", generation.slice(0, 20));
  const proxy = spawn(binary, ["connect", server, generation], { stdio: "pipe" });
  t.after(async () => {
    proxy.kill();
    const client = await Client.open(join(state, "worker.sock")).catch(() => undefined);
    if (client) { const hello = await client.call("hello"); client.close(); process.kill(hello.pid, "SIGTERM"); }
    await rm(server, { recursive: true, force: true });
  });
  const response = new Promise<any>((resolve, reject) => {
    let data = "";
    const timer = setTimeout(() => reject(new Error("Proxy buffered the hello response")), 3000);
    proxy.stdout.on("data", chunk => { data += chunk; if (data.includes("\n")) { clearTimeout(timer); resolve(JSON.parse(data.split("\n")[0])); } });
    proxy.on("error", error => { clearTimeout(timer); reject(error); });
  });
  proxy.stdin.write(JSON.stringify({ id: "hello", method: "hello", params: {} }) + "\n");
  assert.equal((await response).result.protocol, 1);
  assert.equal(proxy.stdin.writableEnded, false);
  assert.ok((await stat(join(state, "worker.sock"))).isSocket());
  assert.ok((await stat(join(state, "worker.lock"))).isFile());
  assert.equal((await stat(join(server, "logs", generation.slice(0, 20), "worker.log"))).mode & 0o777, 0o600);
  assert.equal(existsSync(join(state, "worker.log")), false);
});
