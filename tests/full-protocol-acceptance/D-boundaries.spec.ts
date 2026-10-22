import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import { createNodeSandboxedFsPort } from "../../src/tool/execution-world/SandboxedFsPort.js";
import { createNodeFsPort } from "../../src/tool/execution-world/NodeFsPort.js";

test("D-X16 ToolRuntime write_file commits original FileHistory and cold process restores original bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-file-cold-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const worker = fileURLToPath(new URL("./D-file-worker.ts", import.meta.url));
  const run = async (mode: string) => {
    const result = await promisify(execFile)(process.execPath, ["--import", import.meta.resolve("tsx"), worker, mode, root],
      { env: { ...process.env, NODE_OPTIONS: "" }, timeout: 15000 });
    const line = result.stdout.split("\n").find(value => value.startsWith("D_FILE_RESULT "));
    assert.ok(line, result.stdout + result.stderr);
    return JSON.parse(line.slice("D_FILE_RESULT ".length));
  };
  const saved = await run("save");
  const restored = await run("restore");
  assert.notEqual(saved.pid, restored.pid);
  assert.equal(saved.bytes, "confirmed new bytes");
  assert.equal(restored.bytes, "original bytes");
  t.diagnostic(JSON.stringify({ saved, restored, entry: "ToolRuntime -> builtin write_file -> FileHistory -> original transcript" }));
});

test("D-X06 scoped filesystem rejects asynchronous outside reads and writes without changing sibling bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-fs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const workspace = join(root, "workspace"), sibling = join(root, "sibling");
  await mkdir(workspace); await mkdir(sibling);
  const secret = join(sibling, "secret.txt");
  await writeFile(secret, "private");
  const fs = createNodeSandboxedFsPort({ fs: createNodeFsPort(), sandboxMode: "workspace-write", workspaceRoot: workspace });
  await assert.rejects(fs.readFile(secret), /outside the session workspace/);
  await assert.rejects(fs.writeText(secret, "overwrite", { allowOverwrite: true }), /outside the session workspace/);
  assert.equal(await readFile(secret, "utf8"), "private");
  await fs.writeText(join(workspace, "own.txt"), "allowed");
  assert.equal(await fs.readFile(join(workspace, "own.txt"), { encoding: "utf8" }), "allowed");
});
