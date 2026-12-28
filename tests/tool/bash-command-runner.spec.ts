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

test("shell output preserves Chinese and supplementary characters at every byte boundary", () => {
  const text = "agent_example | \u516c\u6587\u5199\u4f5c | None\n"
    + "\u4f1a\u8bae\u7eaa\u8981\n\u529e\u516c\u4fe1\u606f\u5316\u64cd\u4f5c\u52a9\u624b\n"
    + "\u4f01\u4e1a\u95ee\u7b54\n\u667a\u6167\u95ee\u6570\n\u{20000}\u{1f600}\n";
  const bytes = Buffer.from(text);
  for (const platform of ["darwin", "linux", "win32"] as const) {
    for (let split = 0; split <= bytes.length; split++) {
      const decoder = createShellOutputDecoder(platform);
      const result = decoder.decode(bytes.subarray(0, split))
        + decoder.decode(bytes.subarray(split)) + decoder.flush();
      assert.equal(result, text, `${platform}, split ${split}`);
    }
    const decoder = createShellOutputDecoder(platform);
    const result = Array.from(bytes, byte => decoder.decode(Buffer.from([byte]))).join("")
      + decoder.flush();
    assert.equal(result, text, `${platform}, single-byte chunks`);
  }
});

test("foreground shell preserves independent Chinese stdout and stderr chunks", async () => {
  const child = new FakeChild();
  const runner = new NodeShellCommandRunner((() => child) as never);
  const stdout = "\u516c\u6587\u5199\u4f5c | \u4f1a\u8bae\u7eaa\u8981\n";
  const stderr = "\u4e2d\u6587\u8bca\u65ad\n";
  const progress: string[] = [];
  const run = runner.run("synthetic", {
    cwd: process.cwd(), timeoutMs: 1000,
    onStdout: chunk => progress.push(chunk),
  });
  const out = Buffer.from(stdout), err = Buffer.from(stderr);
  for (let i = 0; i < Math.max(out.length, err.length); i++) {
    if (i < out.length) child.stdout.write(out.subarray(i, i + 1));
    if (i < err.length) child.stderr.write(err.subarray(i, i + 1));
  }
  child.stdout.end();
  child.stderr.end();
  child.emit("close", 0);
  const result = await run;
  assert.equal(result.stdout, stdout);
  assert.equal(result.stderr, stderr);
  assert.equal(progress.join(""), stdout);
});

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

test("Windows shell streams complete characters after detection and replaces damaged UTF-8", () => {
  const decoder = createShellOutputDecoder("win32");
  assert.equal(decoder.decode(Buffer.from([0x41, 0xe4])), "A");
  // A full line selects UTF-8; subsequent partial characters stay buffered.
  assert.equal(decoder.decode(Buffer.from([0xb8, 0xad, 0x0a, 0xf0, 0x9f])), "中\n");
  assert.equal(decoder.decode(Buffer.from([0x98, 0x80, 0xff, 0x42, 0xe4])), "😀�B");
  assert.equal(decoder.flush(), "�");
  assert.equal(decoder.flush(), "");
});

test("Windows detection retains an ambiguous GB18030 prefix across chunks", () => {
  const bytes = Buffer.from([0xc2, 0xa9, 0xbb, 0xe1]);
  for (let split = 0; split <= bytes.length; split++) {
    const decoder = createShellOutputDecoder("win32");
    assert.equal(decoder.decode(bytes.subarray(0, split))
      + decoder.decode(bytes.subarray(split)) + decoder.flush(), "\u6f0f\u4f1a");
  }
});

test("Windows shell keeps one encoding across chunks that are individually valid UTF-8", () => {
  const expected = "9\u03bcm\u666e\u901a\u57fa\u819c\u6bcd\u5377";
  const bytes = Buffer.from("39a6cc6dc6d5cda8bbf9c4a4c4b8beed", "hex");
  // CD A8, C4 A4 and C4 B8 are valid UTF-8 as well as GB18030.
  const chunks = ["39a6cc6dc6d5", "cda8", "bbf9", "c4a4", "c4b8", "beed"];
  const decoder = createShellOutputDecoder("win32");
  assert.equal(chunks.map(hex => decoder.decode(Buffer.from(hex, "hex"))).join("")
    + decoder.flush(), expected);

  for (let split = 0; split <= bytes.length; split++) {
    const splitDecoder = createShellOutputDecoder("win32");
    assert.equal(splitDecoder.decode(bytes.subarray(0, split))
      + splitDecoder.decode(bytes.subarray(split)) + splitDecoder.flush(),
    expected, `split ${split}`);
  }
});

test("Windows shell preserves legacy GB18030 output split across chunks", () => {
  const decoder = createShellOutputDecoder("win32");
  assert.equal(decoder.decode(Buffer.from([0x41, 0xd6])), "A");
  assert.equal(decoder.decode(Buffer.from([0xd0, 0xce])), "中");
  assert.equal(decoder.decode(Buffer.from([0xc4, 0x81])), "文");
  assert.equal(decoder.flush(), "�");
});

test("Windows decoding does not turn meeting-summary text into a Latin character", () => {
  const expected = "\u4f1a\u8bae\u7eaa\u8981";
  for (const bytes of [Buffer.from(expected), Buffer.from("bbe1d2e9bccdd2aa", "hex")]) {
    for (let split = 0; split <= bytes.length; split++) {
      const decoder = createShellOutputDecoder("win32");
      assert.equal(
        decoder.decode(bytes.subarray(0, split))
          + decoder.decode(bytes.subarray(split)) + decoder.flush(),
        expected,
        `bytes=${bytes.toString("hex")}, split=${split}`,
      );
    }
  }
  // An actual Latin character in command output must remain unchanged.
  const literal = "\u4f1a\u8bae\u7eaa\u00c7";
  const decoder = createShellOutputDecoder("win32");
  assert.equal(decoder.decode(Buffer.from(literal)) + decoder.flush(), literal);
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
