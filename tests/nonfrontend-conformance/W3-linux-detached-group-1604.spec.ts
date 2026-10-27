import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createNodeDetachedShellPort, createNodeDetachedExecutableStarter, type DetachedShellHandle } from "../../src/tool/execution-world/DetachedShellPort.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

type Identity = { pid: number; start: string; group: number; state: string };
const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
function identity(pid: number): Identity | undefined {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return { pid, state: fields[0], group: Number(fields[2]), start: fields[19] };
  } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return; throw error; }
}
const live = (owned: Identity) => { const now = identity(owned.pid); return now?.start === owned.start && !["Z", "X"].includes(now.state); };
async function fixture(ignoreTerm: boolean) {
  const cwd = await mkdtemp(join(tmpdir(), "W3-owned-group-")), marker = join(cwd, "descendant.json");
  const script = `const fs=require('node:fs');${ignoreTerm ? "process.on('SIGTERM',()=>{});" : ""}const s=fs.readFileSync('/proc/self/stat','utf8');const f=s.slice(s.lastIndexOf(')')+2).split(' ');fs.writeFileSync(${JSON.stringify(marker)},JSON.stringify({pid:process.pid,state:f[0],group:Number(f[2]),start:f[19]}));process.send('ready');process.disconnect();setInterval(()=>{},1000);setTimeout(()=>process.exit(0),12000);`;
  const leader = join(cwd, "leader.cjs");
  await writeFile(leader, `const c=require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(script)}],{stdio:['ignore','ignore','ignore','ipc']});c.once('message',()=>process.exit(0));`);
  return { cwd, marker, leader, command: `exec ${quote(process.execPath)} ${quote(leader)}` };
}
async function cleanup(owned?: Identity) {
  if (owned && live(owned)) process.kill(owned.pid, "SIGKILL");
  const deadline = Date.now() + 1000;
  while (owned && live(owned) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
  if (owned) assert.equal(live(owned), false, "Only the exact fixture descendant is cleaned");
}
for (const substrate of ["shell", "executable"] as const) {
  test(`W3 Linux ${substrate} handle retains group after leader exit and shared disposal escalates`, { skip: process.platform !== "linux" }, async t => {
    const keepAlive = setInterval(() => undefined, 1000); t.after(() => clearInterval(keepAlive));
    const f = await fixture(true);
    let owned: Identity | undefined;
    const handle: DetachedShellHandle = substrate === "shell"
      ? await createNodeDetachedShellPort().start(f)
      : await createNodeDetachedExecutableStarter()({ executable: process.execPath, args: [f.leader], cwd: f.cwd });
    try {
      assert.deepEqual(await handle.exit, { exitCode: 0, exitSignal: null });
      owned = JSON.parse(await readFile(f.marker, "utf8"));
      assert.equal(owned!.group, handle.pid); assert.equal(live(owned!), true);
      assert.ok(handle.closed); assert.ok(handle.dispose);
      let closed = false; void handle.closed.then(() => { closed = true; });
      await new Promise(resolve => setTimeout(resolve, 40)); assert.equal(closed, false);
      const first = handle.dispose({ graceMs: 30 }); assert.equal(handle.dispose({ graceMs: 30 }), first);
      await first; assert.equal(live(owned!), false); await handle.closed;
      handle.terminate("SIGKILL"); assert.deepEqual(await handle.exit, { exitCode: 0, exitSignal: null });
    } finally { await cleanup(owned); }
  });
}
test("W3 Linux world retains exited leader group, drains it and leaves another owned group untouched", { skip: process.platform !== "linux" }, async t => {
  const keepAlive = setInterval(() => undefined, 1000); t.after(() => clearInterval(keepAlive));
  const f = await fixture(true), other = await fixture(false);
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
  const separate = await createNodeDetachedShellPort().start(other);
  let owned: Identity | undefined, unrelated: Identity | undefined;
  try {
    const handle = await world.detachedShell.start(f); await handle.exit; await separate.exit;
    owned = JSON.parse(await readFile(f.marker, "utf8")); unrelated = JSON.parse(await readFile(other.marker, "utf8"));
    assert.equal(live(owned!), true); assert.equal(live(unrelated!), true);
    const closing = world.dispose(); assert.equal(world.dispose(), closing); await closing;
    assert.equal(live(owned!), false); assert.equal(live(unrelated!), true);
    await assert.rejects(world.detachedShell.start(f), /closed/);
  } finally { await cleanup(owned); await cleanup(unrelated); await world.dispose(); await separate.dispose?.({ graceMs: 30 }); }
});

test("W3 Linux execution abort drains the retained group after leader exit", { skip: process.platform !== "linux" }, async t => {
  const keepAlive = setInterval(() => undefined, 1000); t.after(() => clearInterval(keepAlive));
  const f = await fixture(true), controller = new AbortController();
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access", executionSignal: controller.signal });
  let owned: Identity | undefined;
  try {
    const handle = await world.detachedShell.start(f); await handle.exit;
    owned = JSON.parse(await readFile(f.marker, "utf8")); assert.equal(live(owned!), true);
    controller.abort(); await handle.dispose?.();
    assert.equal(live(owned!), false); await world.dispose();
  } finally { await cleanup(owned); await world.dispose(); }
});
