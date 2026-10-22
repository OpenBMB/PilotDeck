import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

async function worker(args: string[]) {
  const child = spawn(process.execPath, ["--import", "tsx", "tests/full-protocol-acceptance/C-cold-worker.ts", ...args], {
    cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_OPTIONS: "" },
  });
  let stdout = "", stderr = "";
  child.stdout.on("data", data => { stdout += data; }); child.stderr.on("data", data => { stderr += data; });
  const timer = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    await new Promise<void>((resolve, reject) => {
      child.once("error", reject); child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`worker ${code}/${signal}: ${stderr}\n${stdout}`)));
    });
    return JSON.parse(stdout.trim().split("\n").at(-1)!);
  } finally { clearTimeout(timer); }
}

test("real process restart queries original settlement and stats without another send or byte mutation", async () => {
  const root = await mkdtemp(join(tmpdir(), "C-acceptance-cold-"));
  let posts = 0;
  const server = createServer((req, res) => {
    req.resume(); req.on("end", () => {
      posts++; res.setHeader("content-type", "text/event-stream");
      res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: "local" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address(); assert.ok(address && typeof address !== "string");
    const endpoint = `http://127.0.0.1:${address.port}/v1`;
    const write = await worker(["write", root, endpoint]);
    assert.equal(posts, 2); assert.equal(write.liveRows, 2);
    const files = ["transcript.jsonl", "stats.jsonl"];
    const before = await Promise.all(files.map(file => readFile(join(root, file), "utf8")));
    assert.equal(before[0]!.trim().split("\n").filter(line => JSON.parse(line).type === "model_invocation_settled").length, 2);
    const read = await worker(["read", root, endpoint, write.cursor]);
    assert.notEqual(read.pid, write.pid); assert.notEqual(read.pid, process.pid);
    assert.equal(read.liveRows, 0); assert.equal(posts, 2);
    assert.deepEqual(await Promise.all(files.map(file => readFile(join(root, file), "utf8"))), before);
  } finally {
    server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  }
});
