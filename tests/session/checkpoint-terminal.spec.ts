import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createTerminalTool } from "../../src/tool/builtin/terminal.js";
import { PersistentTerminalRuntime } from "../../src/runtime/terminal/PersistentTerminalRuntime.js";
import { fixture, assertUnattributed, nodeCommand } from "./checkpoint-execution-fixture.js";

test("a finite PTY retains the workspace lease after the observation deadline and captures its final write", async t => {
  const f = await fixture(t), runtime = new PersistentTerminalRuntime();
  t.after(() => runtime.dispose());
  const tool = createTerminalTool(runtime);
  await f.toolWrite("B");
  const first = await tool.execute({ command: nodeCommand("setTimeout(() => { require('node:fs').writeFileSync('a.txt','C'); process.exit(7); }, 200)"), lifecycle: "finite", wait_ms: 0 }, f.context);
  assert.equal(first.data!.status, "running");
  assert.equal(f.store.busy, true);
  let result = first;
  const deadline = Date.now() + 10_000;
  while (result.data!.status === "running") {
    assert.ok(Date.now() < deadline);
    result = await tool.execute({ terminal_id: first.data!.terminal_id, command: "", wait_ms: 200 }, f.context);
  }
  assert.equal(result.data!.exitCode, 7);
  assert.equal(f.store.busy, false, "Final output must not precede checkpoint completion");
  await assertUnattributed(f, "C");
});

test("closing a finite terminal releases the workspace lease and permits later file edits", async t => {
  const f = await fixture(t), runtime = new PersistentTerminalRuntime();
  t.after(() => runtime.dispose());
  const tool = createTerminalTool(runtime);
  const first = await tool.execute({ command: nodeCommand("setInterval(() => {}, 1000)"), lifecycle: "finite", wait_ms: 0 }, f.context);
  assert.equal(f.store.busy, true);
  await tool.execute({ terminal_id: first.data!.terminal_id, command: "", close: true }, f.context);
  const deadline = Date.now() + 10_000;
  while (f.store.busy) { assert.ok(Date.now() < deadline, "Terminal close must release its lease"); await delay(10); }
  await f.toolWrite("D");
  await f.history.finishTurn("complete");
});
