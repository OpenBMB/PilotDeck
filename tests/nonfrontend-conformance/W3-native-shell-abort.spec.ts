import assert from "node:assert/strict";
import test from "node:test";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeShellCommandRunner } from "../../src/tool/builtin/bash/commandRunner.js";

test("W3 pre-aborted native shell must not create filesystem effects", async () => {
  const root = await mkdtemp(join(tmpdir(), "W3-shell-abort-"));
  const marker = join(root, "effect");
  const controller = new AbortController();
  controller.abort(new Error("cancelled before dispatch"));
  try {
    await new NodeShellCommandRunner().run("printf effect > effect", {
      cwd: root, env: process.env, timeoutMs: 1000, signal: controller.signal,
    }).catch(() => undefined);
    assert.equal(await access(marker).then(() => true, () => false), false,
      "native shell ran after prior cancellation and wrote the marker");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
