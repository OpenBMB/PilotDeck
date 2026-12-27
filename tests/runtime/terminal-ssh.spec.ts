import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { PersistentTerminalRuntime, type TerminalInput, type TerminalOutput } from "../../src/runtime/terminal/PersistentTerminalRuntime.js";
import { createTerminalTool } from "../../src/tool/builtin/terminal.js";
import { createDefaultPermissionContext } from "../../src/permission/index.js";

// Explicit opt-in only: uses the caller's SSH authentication for this host.
const host = process.env.PILOTDECK_TEST_SSH_HOST;
test("SSH retains the same remote shell across tool calls and never falls back locally", { skip: !host, timeout: 30_000 }, async t => {
  assert.match(host!, /^[a-zA-Z0-9_][a-zA-Z0-9_.@:-]*$/);
  const cwd = await mkdtemp(join(tmpdir(), "pilotdeck-ssh-"));
  const runtime = new PersistentTerminalRuntime();
  t.after(async () => { runtime.dispose(); await rm(cwd, { recursive: true, force: true }); });
  const tool = createTerminalTool(runtime);
  const context = { sessionId: "ssh-smoke", turnId: "first", cwd, permissionMode: "bypassPermissions" as const,
    permissionContext: createDefaultPermissionContext({ cwd, mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }) };
  let id: string | undefined;
  const call = async (input: Partial<TerminalInput>) => {
    const output = await tool.execute({ command: "", ...(id ? { terminal_id: id } : {}), ...input }, context);
    assert.ok(output.data); id = output.data.terminal_id; return output.data;
  };
  const until = async (initial: TerminalOutput, predicate: (result: TerminalOutput, output: string) => boolean) => {
    let result = initial, output = initial.output;
    const deadline = Date.now() + 10_000;
    while (!predicate(result, output)) {
      assert.ok(Date.now() < deadline, `SSH did not reach the expected state (status=${result.status}).`);
      if (result.status !== "running") assert.fail(`SSH ended early (exitCode=${result.exitCode}).`);
      result = await call({ wait_ms: 500 }); output += result.output;
    }
    return { result, output };
  };
  const opened = await call({ command: `ssh -o BatchMode=yes -o ConnectTimeout=10 ${host}`, wait_ms: 100 });
  assert.equal(opened.status, "running");
  const ready = await until(await call({ is_input: true, command: "stty -echo; export PILOTDECK_SYNTHETIC_STATE=persisted; cd /tmp; printf '\\nPD_READY:%s\\n' \"$$\"\n" }), (_, output) => /PD_READY:\d+/.test(output));
  const remotePid = /PD_READY:(\d+)/.exec(ready.output)![1];
  context.turnId = "second";
  const state = await until(await call({ is_input: true, command: "printf '\\nPD_STATE:%s|%s|%s\\n' \"$PILOTDECK_SYNTHETIC_STATE\" \"$PWD\" \"$$\"\n" }), (_, output) => output.includes(`PD_STATE:persisted|/tmp|${remotePid}`));
  assert.equal(state.result.terminal_id, opened.terminal_id);
  assert.equal(state.result.exitCode, null);
  const delayed = await call({ is_input: true, command: "sleep 0.3; printf '\\nPD_ASYNC:%s\\n' done\n", wait_ms: 10 });
  assert.equal(delayed.status, "running");
  await until(delayed, (_, output) => output.includes("PD_ASYNC:done"));
  const ended = await until(await call({ is_input: true, command: "exit\n" }), result => result.status === "exited");
  assert.equal(ended.result.exitCode, 0);
  await assert.rejects(call({ is_input: true, command: "echo must-not-run-locally\n" }), /ended; input was not sent/);
});
