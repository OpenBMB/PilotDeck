import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createNodeDetachedExecutableStarter } from "../../src/tool/execution-world/DetachedShellPort.js";
import { createNodeExecutionWorldBundle } from "../../src/tool/execution-world/ExecutionWorldBundle.js";

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
async function live(pid: number) {
  try { const stat = await readFile(`/proc/${pid}/stat`, "utf8"); return !["Z", "X"].includes(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[0]); }
  catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return false; throw error; }
}
async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), "W2-rq29-")), marker = join(cwd, "child"), term = join(cwd, "term");
  const code = `const fs=require('fs');process.on('SIGTERM',()=>fs.writeFileSync(${JSON.stringify(term)},'TERM'));fs.writeFileSync(${JSON.stringify(marker)},String(process.pid));process.send('ready');process.disconnect();setInterval(()=>{},1000);setTimeout(()=>process.exit(0),12000);`;
  const leader = join(cwd, "leader.cjs");
  await writeFile(leader, `const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(code)}],{stdio:['ignore','ignore','ignore','ipc']});c.once('message',()=>process.exit(23));`);
  return { cwd, marker, term, leader, command: `exec ${quote(process.execPath)} ${quote(leader)}` };
}

test("RQ29 Linux independent TERM then KILL shares disposal and preserves nonzero leader result", { skip: process.platform !== "linux" }, async () => {
  const f = await fixture();
  const keepAlive = setInterval(() => undefined, 1000);
  const handle = await createNodeDetachedExecutableStarter()({ executable: process.execPath, args: [f.leader], cwd: f.cwd });
  let pid: number | undefined;
  try {
    assert.deepEqual(await handle.exit, { exitCode: 23, exitSignal: null });
    pid = Number(await readFile(f.marker, "utf8"));
    assert.equal(await live(pid), true);
    const first = handle.dispose!({ graceMs: 200 });
    assert.equal(handle.dispose!({ graceMs: 1 }), first);
    for (let i = 0; i < 30; i++) { try { await readFile(f.term); break; } catch { await pause(5); } }
    assert.equal(await readFile(f.term, "utf8"), "TERM");
    assert.equal(await live(pid), true);
    await first; await handle.closed;
    assert.equal(await live(pid), false);
    assert.deepEqual(await handle.exit, { exitCode: 23, exitSignal: null });
    handle.terminate("SIGKILL");
  } finally {
    if (pid && await live(pid)) process.kill(pid, "SIGKILL");
    await handle.dispose!(); clearInterval(keepAlive); await rm(f.cwd, { recursive: true, force: true });
  }
});

test("RQ29 Linux world preserves original provider and held-group errors together", { skip: process.platform !== "linux" }, async () => {
  const f = await fixture();
  const keepAlive = setInterval(() => undefined, 1000);
  const world = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
  const original = new Error("RQ29 original provider disposal"), group = new Error("RQ29 original group disposal");
  let pid: number | undefined, closing: Promise<void> | undefined;
  const backgroundDispose = world.backgroundTasks.dispose.bind(world.backgroundTasks);
  try {
    const handle = await world.detachedShell.start(f); await handle.exit;
    pid = Number(await readFile(f.marker, "utf8"));
    const dispose = handle.dispose!.bind(handle);
    handle.dispose = async () => { await dispose({ graceMs: 20 }); throw group; };
    world.backgroundTasks.dispose = async () => { await backgroundDispose(); throw original; };
    closing = world.dispose(); assert.equal(world.dispose(), closing);
    const error = await closing.then(() => undefined, error => error);
    assert.equal(await live(pid), false, "Fixture group drained despite injected reporting failures");
    const leaves = (error: unknown): unknown[] => error instanceof AggregateError ? error.errors.flatMap(leaves) : [error];
    assert.ok(leaves(error).includes(group), "Held-group original error must be retained");
    assert.ok(leaves(error).includes(original), "Provider original error must not be replaced by finally cleanup");
  } finally {
    await closing?.catch(() => undefined);
    if (pid && await live(pid)) process.kill(pid, "SIGKILL");
    clearInterval(keepAlive); await rm(f.cwd, { recursive: true, force: true });
  }
});
