import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EdgeClawMemoryService } from "../../src/context/memory/edgeclaw-memory-core/src/service.js";

test("dream stage disposal after its explicit close performs no second database close", async t => {
  const root = await mkdtemp(join(tmpdir(), "memory-stage-close-"));
  const service = new EdgeClawMemoryService({ workspaceDir: root, rootDir: root });
  t.after(async () => { service.close(); await rm(root, { recursive: true, force: true }); });
  const diagnostics: string[] = [];
  t.mock.method(process.stderr, "write", (value: string | Uint8Array) => { diagnostics.push(String(value)); return true; });
  const stage = service.repository.createDreamStage();
  stage.repository.close();
  stage.dispose();
  stage.dispose();
  for (const path of [stage.stagedDbPath, stage.stagedWorkspaceRoot, stage.stagedGlobalRoot]) await assert.rejects(access(path), { code: "ENOENT" });
  assert.equal(diagnostics.some(line => line.includes("sqlite-stage-close") || line.includes("ERR_INVALID_STATE")), false);
  service.close();
  service.close();
});
