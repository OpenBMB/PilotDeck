import assert from "node:assert/strict";
import { fork, type ChildProcess } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";

type Message = { state: string; pid: number; [key: string]: unknown };
type Worker = { child: ChildProcess; exit: Promise<void>; next(): Promise<Message>; kill(): void; logs(): Promise<void> };
async function fixture(t: TestContext) {
  const base = process.env.A_GAP_ARTIFACT_ROOT ?? join(tmpdir(), "pilotdeck-gap-acceptance");
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(join(base, "A-recovery-"));
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: local-only
      models: { test: {} }
`);
  const children: Worker[] = [];
  const evidence: unknown[] = [];
  function worker(mode: string, endpoint = ""): Worker {
    const child = fork(new URL("./A-recovery-worker.ts", import.meta.url), [root, mode, endpoint], {
      execArgv: ["--import", "tsx"], stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    let stdout = "", stderr = "";
    const queue: Message[] = []; let waiting: ((value: Message) => void) | undefined;
    let expectedKill = false;
    const exit = new Promise<void>((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => {
        evidence.push({ mode, pid: child.pid, code, signal });
        if (code === 0 || (expectedKill && signal === "SIGKILL")) resolve();
        else reject(new Error(`${mode} exit ${code}/${signal}: ${stderr}`));
      });
    });
    void exit.catch(() => {});
    child.stdout?.on("data", value => { stdout += String(value); });
    child.stderr?.on("data", value => { stderr += String(value); });
    child.on("message", value => {
      const message = value as Message; evidence.push({ mode, ...message });
      if (waiting) { const resolve = waiting; waiting = undefined; resolve(message); } else queue.push(message);
    });
    const next = async () => {
      const message = queue.shift() ?? await Promise.race([
        new Promise<Message>(resolve => { waiting = resolve; }),
        exit.then(() => { throw new Error(`${mode} exited without expected message: ${stderr}`); }),
      ]);
      assert.notEqual(message.state, "failed", JSON.stringify(message));
      assert.equal(message.pid, child.pid); return message;
    };
    const item = { child, exit, next, kill() { expectedKill = true; child.kill("SIGKILL"); },
      async logs() { await writeFile(join(root, `${mode}.stdout.log`), stdout); await writeFile(join(root, `${mode}.stderr.log`), stderr); } };
    children.push(item); return item;
  }
  t.after(async () => {
    for (const value of children) if (value.child.exitCode === null && value.child.signalCode === null) value.kill();
    await Promise.allSettled(children.map(value => value.exit));
    for (const value of children) await value.logs();
    await writeFile(join(root, "process-evidence.json"), JSON.stringify(evidence, null, 2));
    t.diagnostic(`retained ${root}`);
  });
  async function finish(value: ReturnType<typeof worker>) {
    assert.equal((await value.next()).state, "closed"); await value.exit;
  }
  return { root, worker, finish };
}

test("complete native business commit survives ack loss across two processes without repeating effects", { timeout: 30000 }, async t => {
  const f = await fixture(t); const first = f.worker("commit-write");
  const saved = await first.next(); assert.equal(saved.state, "complete-ack-lost"); await f.finish(first);
  const second = f.worker("commit-read"); const read = await second.next();
  assert.notEqual(first.child.pid, second.child.pid); assert.equal(read.state, "confirmed");
  assert.equal(read.receiptId, saved.receiptId); assert.equal(read.replayedEffects, 0); await f.finish(second);
});

test("killing an active partial native append leaves explicit diagnostics and an unclaimed residual lock", { timeout: 30000 }, async t => {
  const f = await fixture(t); const first = f.worker("crash-write");
  const barrier = await first.next(); assert.equal(barrier.state, "partial-append-durable");
  const before = await readFile(String(barrier.path), "utf8");
  assert.equal(before.endsWith("\n"), false); first.kill(); await first.exit;
  const second = f.worker("crash-read"); const read = await second.next();
  assert.notEqual(first.child.pid, second.child.pid); assert.equal(read.state, "partial-rejected");
  assert.equal(read.lockRetained, true); assert.equal(await readFile(String(barrier.path), "utf8"), before); await f.finish(second);
});

test("a pending dialog exits with its process and recovers only as native durable context", { timeout: 30000 }, async t => {
  const f = await fixture(t); const first = f.worker("wait-write");
  const waiting = await first.next(); assert.equal(waiting.state, "waiting"); assert.equal(waiting.resumed, 0);
  first.kill(); await first.exit;
  const second = f.worker("wait-read"); const read = await second.next();
  assert.notEqual(first.child.pid, second.child.pid); assert.equal(read.state, "durable-context-only");
  assert.equal(read.modelCalls, 0); assert.equal(read.entries, 2); await f.finish(second);
});

test("Registry Factory A2A recovers exact two-task refs in a second process without business HTTP or duplicate consumption", { timeout: 40000 }, async t => {
  const f = await fixture(t); const requests: { method: string; taskId?: string }[] = [];
  const queryCounts = new Map<string, number>(); let endpoint = "";
  const server = createServer(async (req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    if (req.method === "GET") {
      requests.push({ method: "card" }); res.end(JSON.stringify({ name: "controlled", description: "local fixture", version: "1",
        capabilities: {}, skills: [], defaultInputModes: ["text/plain"], defaultOutputModes: ["text/plain"],
        supportedInterfaces: [{ url: endpoint, protocolBinding: "JSONRPC", protocolVersion: "1.0" }] })); return;
    }
    let text = ""; for await (const chunk of req) text += chunk;
    const body = JSON.parse(text); const id = body.method === "SendMessage" ? `task-${body.params.message.messageId}` : body.params.id;
    requests.push({ method: body.method, taskId: id });
    const count = body.method === "GetTask" ? (queryCounts.get(id) ?? 0) + 1 : 0; queryCounts.set(id, count);
    const task = { id, contextId: "shared-context", status: { state: count ? (id === "task-one" ? "TASK_STATE_COMPLETED" : "TASK_STATE_FAILED") : "TASK_STATE_INPUT_REQUIRED" },
      artifacts: [{ artifactId: `artifact-${id}`, parts: [{ text: `${id}-snapshot-${count}` }] }] };
    res.end(JSON.stringify({ jsonrpc: "2.0", id: body.id, result: body.method === "SendMessage" ? { task } : task }));
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address(); assert.ok(address && typeof address !== "string"); endpoint = `http://127.0.0.1:${address.port}/rpc`;
  t.after(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await writeFile(join(f.root, "peer-requests.json"), JSON.stringify(requests, null, 2)); });
  const first = f.worker("a2a-write", endpoint); assert.equal((await first.next()).state, "two-terminals-consumed"); await f.finish(first);
  const before = requests.length; const second = f.worker("a2a-read", endpoint);
  const cold = await second.next(); assert.notEqual(first.child.pid, second.child.pid);
  assert.equal(cold.state, "two-terminals-cold"); assert.equal(cold.terminalCount, 2); await f.finish(second);
  assert.deepEqual(requests.slice(before), [{ method: "card" }]);
  assert.deepEqual(requests.filter(item => item.method !== "card").map(item => item.method), ["SendMessage", "SendMessage", "GetTask", "GetTask", "GetTask", "GetTask"]);
});
