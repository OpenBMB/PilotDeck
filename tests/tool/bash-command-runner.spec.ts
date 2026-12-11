import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { NodeShellCommandRunner, createShellOutputDecoder } from "../../src/tool/builtin/bash/commandRunner.js";
import { resolveDefaultCommandShell } from "../../src/runtime/commandShell.js";

class FakeChild extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly pid = 4242;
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
