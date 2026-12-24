import test from "node:test";
import assert from "node:assert/strict";
import { join, resolve } from "node:path";

import { buildTurnEnvironment } from "../../src/agent/loop/AgentLoop.js";

test("turn environment provides an isolated PilotDeck-owned work directory", () => {
  const cwd = resolve('/workspace/project');
  const env = buildTurnEnvironment(
    { PATH: "/custom/bin", KEEP_ME: "yes" },
    cwd,
    "web:s_123/unsafe",
    "turn:456 unsafe",
  );

  assert.equal(env.PATH, "/custom/bin");
  assert.equal(env.KEEP_ME, "yes");
  assert.equal(env.PILOTDECK_SESSION_ID, "web:s_123/unsafe");
  assert.equal(env.PILOTDECK_TURN_ID, "turn:456 unsafe");
  assert.equal(
    env.PILOTDECK_WORK_DIR,
    join(cwd, ".pilotdeck", "work", "web-s_123-unsafe"),
  );
  for (const key of ["TMPDIR", "TMP", "TEMP"]) {
    assert.equal(env[key], env.PILOTDECK_WORK_DIR);
  }
  assert.equal(env.PILOTDECK_PROJECT_DIR, cwd);
  assert.equal(
    buildTurnEnvironment({}, cwd, "web:s_123/unsafe", "next-turn").PILOTDECK_WORK_DIR,
    env.PILOTDECK_WORK_DIR,
  );
});

test("turn environment inherits the process environment when no override is configured", () => {
  const markerName = "PILOTDECK_TURN_ENV_INHERITANCE_TEST";
  const previousMarker = process.env[markerName];
  process.env[markerName] = "inherited";

  try {
    const env = buildTurnEnvironment(undefined, "/workspace/project", "session", "turn");

    assert.equal(env[markerName], "inherited");
    const pathKey = Object.keys(process.env).find(key => key.toUpperCase() === 'PATH') ?? 'PATH';
    assert.equal(env[pathKey], process.env[pathKey]);
  } finally {
    if (previousMarker === undefined) {
      delete process.env[markerName];
    } else {
      process.env[markerName] = previousMarker;
    }
  }
});

test("Windows temporary environment removes inherited case aliases without mutating the source", () => {
  const base = Object.freeze({
    Temp: "stale-temp", tmp: "stale-tmp", TmpDir: "stale-tmpdir",
    pilotdeck_work_dir: "stale-work", Path: "keep-path", KEEP: "yes",
  });
  const env = buildTurnEnvironment(base, resolve("/workspace/project"), "session", "turn", "win32");
  for (const key of ["TEMP", "TMP", "TMPDIR", "PILOTDECK_WORK_DIR"]) {
    assert.deepEqual(Object.keys(env).filter(name => name.toUpperCase() === key), [key]);
    assert.equal(env[key], env.PILOTDECK_WORK_DIR);
  }
  assert.equal(env.Path, base.Path);
  assert.equal(env.KEEP, base.KEEP);
  assert.equal(base.Temp, "stale-temp");
});

test("only a matching command hook joins the pending execution environment", async t => {
  const { HookRuntime, CommandHookExecutor } = await import("../../src/extension/index.js");
  const { LifecycleRuntime } = await import("../../src/lifecycle/runtime/LifecycleRuntime.js");
  const executor = new CommandHookExecutor();
  const command = t.mock.method(executor, "execute", async () => ({
    stdout: "", stderr: "", exitCode: 0, outcome: "success", output: { type: "sync" },
  }));
  const lifecycle = new LifecycleRuntime(new HookRuntime({
    PreToolUse: [{ matcher: "bash", hooks: [{ type: "command", command: "fixture" }] }],
  }, executor));
  const resolveCommandEnv = t.mock.fn(async () => ({ UV_PYTHON: "verified" }));
  const input = { baseInput: { sessionId: "test", transcriptPath: "", cwd: process.cwd() }, resolveCommandEnv };
  await lifecycle.dispatch({ ...input, event: "UserPromptSubmit" });
  assert.equal(resolveCommandEnv.mock.callCount(), 0);
  await lifecycle.dispatch({ ...input, event: "PreToolUse", matchQuery: "bash" });
  assert.equal(resolveCommandEnv.mock.callCount(), 1);
  assert.equal(command.mock.calls[0]!.arguments[0]!.env?.UV_PYTHON, "verified");
});
