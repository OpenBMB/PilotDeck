import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { NodeShellCommandRunner, createShellOutputDecoder } from "../../src/tool/builtin/bash/commandRunner.js";
import { PilotDeckToolRuntimeError } from "../../src/tool/protocol/errors.js";
import { resolveDefaultCommandShell } from "../../src/runtime/commandShell.js";

class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
}

test("foreground bash runner invokes the resolved shell explicitly", async () => {
  const child = new FakeChild();
  let invocation: { command: string; args: string[]; options: Record<string, unknown> } | undefined;
  const env = { ...process.env, PILOTDECK_TEST_SHELL: "runner" };
  const runner = new NodeShellCommandRunner(((command: string, args: string[], options: Record<string, unknown>) => {
    invocation = { command, args, options };
    return child;
  }) as never);

  const resultPromise = runner.run("printf ok", { cwd: "/tmp", env, timeoutMs: 1000 });
  child.stdout.end("ok");
  child.stderr.end();
  child.emit("close", 0);
  const result = await resultPromise;
  const expected = resolveDefaultCommandShell({ env });

  assert.equal(invocation?.command, expected.shell);
  assert.deepEqual(invocation?.args, expected.args("printf ok"));
  assert.equal(invocation?.options.shell, undefined);
  assert.equal(invocation?.options.cwd, "/tmp");
  assert.equal(invocation?.options.env, env);
  assert.equal(invocation?.options.detached, process.platform !== "win32");
  assert.equal(invocation?.options.windowsVerbatimArguments, expected.windowsVerbatimArguments);
  assert.equal(result.exitCode, 0);
  assert.equal(result.stdout, "ok");
});

test("Windows shell streams complete characters promptly and replaces damaged UTF-8", () => {
  const decoder = createShellOutputDecoder("win32");
  assert.equal(decoder.decode(Buffer.from([0x41, 0xe4])), "A");
  // Complete 中 while starting a four-byte character in the same chunk.
  assert.equal(decoder.decode(Buffer.from([0xb8, 0xad, 0xf0, 0x9f])), "中");
  assert.equal(decoder.decode(Buffer.from([0x98, 0x80, 0xff, 0x42, 0xe4])), "😀�B");
  assert.equal(decoder.flush(), "�");
  assert.equal(decoder.flush(), "");
});

test("Windows shell preserves legacy GB18030 output split across chunks", () => {
  const decoder = createShellOutputDecoder("win32");
  assert.equal(decoder.decode(Buffer.from([0x41, 0xd6])), "A");
  assert.equal(decoder.decode(Buffer.from([0xd0, 0xce])), "中");
  assert.equal(decoder.decode(Buffer.from([0xc4, 0x81])), "文");
  assert.equal(decoder.flush(), "�");
});

test("foreground shell returns partial output and its exit status after both pipes end mid-character", async () => {
  const runner = new NodeShellCommandRunner();
  const stdout: string[] = [];
  const stderr: string[] = [];
  const script = [
    "process.stdout.write(Buffer.from([0xe4,0xb8,0xad,0xf0,0x9f]))",
    "process.stderr.write(Buffer.from([0xe6,0x96,0x87,0xe4]))",
    "process.exitCode=23",
  ].join(";");
  const node = process.execPath.replaceAll("\\", "/");
  const result = await runner.run(`"${node}" -e "${script}"`, {
    cwd: process.cwd(), timeoutMs: 10_000,
    onStdout: chunk => stdout.push(chunk),
    onStderr: chunk => stderr.push(chunk),
  });

  assert.equal(result.exitCode, 23);
  assert.equal(result.timedOut, false);
  assert.equal(result.stdout, "中�");
  assert.equal(result.stderr, "文�");
  assert.equal(stdout.join(""), result.stdout);
  assert.equal(stderr.join(""), result.stderr);
});

test("a cancellation already delivered before dispatch never starts a shell", async () => {
  const child = new FakeChild();
  let calls = 0;
  const runner = new NodeShellCommandRunner((() => {
    calls++;
    queueMicrotask(() => child.emit("close", 0));
    return child;
  }) as never);

  await assert.rejects(runner.run("echo marker", {
    cwd: process.cwd(), timeoutMs: 1000, signal: AbortSignal.abort(),
  }), { code: "tool_aborted" });
  assert.equal(calls, 0);
});

test("cancellation during a command reports the interruption with its final output", async () => {
  const child = new FakeChild();
  const runner = new NodeShellCommandRunner((() => child) as never);
  const controller = new AbortController();
  const result = runner.run("echo marker", {
    cwd: process.cwd(), timeoutMs: 1000, signal: controller.signal,
  });
  child.stdout.write(Buffer.from([0xe4, 0xb8, 0xad, 0xe4]));
  controller.abort();
  child.emit("close", null);
  await assert.rejects(result, (error) => {
    assert.ok(error instanceof PilotDeckToolRuntimeError);
    assert.equal(error.code, "tool_aborted");
    assert.equal(error.details?.stdout, "中�");
    assert.equal(error.details?.timedOut, false);
    return true;
  });
});

test("a real execution deadline remains a timeout through late cancellation and forced pipe cleanup", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const child = new FakeChild();
  const runner = new NodeShellCommandRunner((() => child) as never);
  const controller = new AbortController();
  const run = runner.run("echo marker", {
    cwd: process.cwd(), timeoutMs: 25, signal: controller.signal,
  });
  child.stderr.write(Buffer.from([0x41, 0xe4]));
  t.mock.timers.tick(25);
  controller.abort();
  t.mock.timers.tick(15_000);
  const result = await run;
  assert.equal(result.timedOut, true);
  assert.match(result.stderr, /^A�\n\[PilotDeck\] Process did not exit/);
  assert.ok(child.stdout.destroyed && child.stderr.destroyed);
});

test("an exited Windows shell retains output while its pipes are actively draining", {
  skip: process.platform !== "win32",
}, async () => {
  const child = new FakeChild();
  const runner = new NodeShellCommandRunner((() => child) as never);
  const run = runner.run("echo marker", { cwd: process.cwd(), timeoutMs: 2000 });
  child.emit("exit", 0);
  child.stdout.write(Buffer.from([0x41, 0xe4]));
  await new Promise(resolve => setTimeout(resolve, 150));
  child.stdout.write(Buffer.from([0xb8]));
  await new Promise(resolve => setTimeout(resolve, 150));
  child.stdout.end(Buffer.from([0xad]));
  child.emit("close", 0);
  const result = await run;
  assert.equal(result.stdout, "A中");
  assert.equal(result.exitCode, 0);
  assert.equal(result.timedOut, false);
});

test("an exited Windows shell does not time out while its inherited pipes close", {
  skip: process.platform !== "win32",
}, async () => {
  const child = new FakeChild();
  const runner = new NodeShellCommandRunner((() => child) as never);
  const run = runner.run("echo marker", { cwd: process.cwd(), timeoutMs: 25 });
  child.emit("exit", 7);
  await new Promise(resolve => setTimeout(resolve, 50));
  child.stderr.end("last diagnostic");
  child.emit("close", 7);
  const result = await run;
  assert.equal(result.stderr, "last diagnostic");
  assert.equal(result.exitCode, 7);
  assert.equal(result.timedOut, false);
});
