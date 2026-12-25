import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm, access, readdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { TerminalTextStream } from "../../src/runtime/terminal/TerminalTextStream.js";
import { PersistentTerminalRuntime, type PersistentTerminalOptions, type TerminalOutput } from "../../src/runtime/terminal/PersistentTerminalRuntime.js";

async function fixture(t: TestContext, options?: PersistentTerminalOptions) {
  const cwd = await mkdtemp(join(tmpdir(), "pilotdeck-terminal-"));
  const runtime = new PersistentTerminalRuntime(options);
  t.after(() => { runtime.dispose(); return rm(cwd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); });
  const context = { sessionId: "owner", cwd };
  let sequence = 0;
  return {
    runtime, context,
    async start(source: string, wait_ms = 1000, extra = {}) {
      const path = join(cwd, `program-${sequence++}.cjs`);
      await writeFile(path, source);
      return runtime.execute({ command: `"${process.execPath}" "${path}"`, wait_ms }, { ...context, ...extra });
    },
    async until(initial: TerminalOutput, predicate: (result: TerminalOutput, output: string) => boolean) {
      let result = initial, output = initial.output;
      const deadline = Date.now() + 10_000;
      while (!predicate(result, output)) {
        assert.ok(Date.now() < deadline, `Terminal did not reach expected state: ${JSON.stringify(result)} / ${output}`);
        result = await runtime.execute({ terminal_id: result.terminal_id, command: "", wait_ms: 100 }, context);
        output += result.output;
      }
      return { result, output };
    },
  };
}

test("PTY state and asynchronous output survive multiple calls without an active listener", async t => {
  const f = await fixture(t);
  const first = await f.start(`
    const rl = require('node:readline').createInterface({ input: process.stdin });
    let value = 'initial';
    console.log('TTY=' + Boolean(process.stdin.isTTY && process.stdout.isTTY));
    rl.on('line', line => {
      if (line.startsWith('set ')) { value = line.slice(4); console.log('SAVED'); }
      if (line === 'get') console.log('VALUE=' + value);
      if (line === 'later') setTimeout(() => { console.log('ASYNC_OUTPUT'); require('node:fs').writeFileSync('output-ready', 'ready'); }, 150);
      if (line === 'exit') process.exit(7);
    });
  `);
  assert.match((await f.until(first, (_, output) => output.includes("TTY=true"))).output, /TTY=true/);
  const send = (command: string) => f.runtime.execute({ terminal_id: first.terminal_id, is_input: true, command }, f.context);
  await f.until(await send("set retained\n"), (_, output) => output.includes("SAVED"));
  const second = await f.until(await send("get\n"), (_, output) => output.includes("VALUE=retained"));
  assert.equal(second.result.terminal_id, first.terminal_id);
  assert.equal(second.result.exitCode, null);
  await send("later\n");
  // The file signals that output was produced with no tool observation active.
  const deadline = Date.now() + 5000;
  while (true) {
    try { await access(join(f.context.cwd, "output-ready")); break; }
    catch { assert.ok(Date.now() < deadline); await delay(10); }
  }
  const later = await f.until(await f.runtime.execute({ command: "", terminal_id: first.terminal_id }, f.context), (_, output) => output.includes("ASYNC_OUTPUT"));
  assert.match(later.output, /ASYNC_OUTPUT/);
  const ended = await f.until(await send("exit\n"), r => r.status === "exited");
  assert.equal(ended.result.exitCode, 7);
  await assert.rejects(send("get\n"), /ended; input was not sent/);
});

test("an observation deadline preserves the process and its eventual completion", async t => {
  const f = await fixture(t);
  const first = await f.start("setTimeout(() => { console.log('COMPUTATION_DONE'); process.exit(0); }, 300)", 10);
  assert.equal(first.status, "running");
  assert.equal(first.exitCode, null);
  const ended = await f.until(first, r => r.status === "exited");
  assert.match(ended.output, /COMPUTATION_DONE/);
  assert.equal(ended.result.exitCode, 0);
  const empty = await f.runtime.execute({ command: "", terminal_id: first.terminal_id }, f.context);
  assert.equal(empty.output, "");
  assert.equal(empty.hasMore, false);
});

test("local shell directory and environment persist, while terminals stay isolated", { skip: process.platform === "win32" }, async t => {
  const f = await fixture(t);
  const first = await f.runtime.execute({ command: "/bin/bash --noprofile --norc -i" }, f.context);
  const send = (command: string) => f.runtime.execute({ terminal_id: first.terminal_id, is_input: true, command }, f.context);
  await send("export PILOTDECK_SYNTHETIC_STATE=retained; cd /; printf 'SET_%s\\n' done\n");
  const state = await f.until(await send("printf 'STATE=%s:%s\\n' \"$PILOTDECK_SYNTHETIC_STATE\" \"$PWD\"\n"), (_, out) => out.includes("STATE=retained:/"));
  assert.match(state.output, /STATE=retained:\//);
  const separate = await f.runtime.execute({ command: "printf 'SEPARATE=%s' \"${PILOTDECK_SYNTHETIC_STATE-unset}\"" }, f.context);
  assert.match((await f.until(separate, r => r.status === "exited")).output, /SEPARATE=unset/);
  await f.until(await send("exit\n"), r => r.status === "exited");
});

test("output is bounded, replayable and reports overflow and unread chunks", async t => {
  const f = await fixture(t, { maxOutputChars: 64, maxReadChars: 16 });
  const first = await f.start("process.stdout.write('x'.repeat(200) + '😀DONE')");
  await f.until(first, r => r.status === "exited");
  let read = await f.runtime.execute({ terminal_id: first.terminal_id, command: "", offset: 0 }, f.context);
  assert.equal(read.truncated, true);
  assert.equal(read.hasMore, true);
  assert.ok(read.output.length <= 16);
  let output = read.output;
  while (read.hasMore) {
    read = await f.runtime.execute({ terminal_id: first.terminal_id, command: "", offset: read.nextOffset }, f.context);
    output += read.output;
  }
  assert.ok(output.length <= 64);
  assert.ok(output.endsWith("😀DONE"), JSON.stringify(output));
  assert.equal(output.includes("�"), false);
  assert.equal(read.nextOffset, read.totalChars);
});

test("ownership, overlapping writes, explicit close and disposal are enforced", async t => {
  const f = await fixture(t);
  const first = await f.start("setInterval(() => {}, 1000)", 0);
  const read = { command: "", terminal_id: first.terminal_id, wait_ms: 300 };
  await assert.rejects(f.runtime.execute(read, { ...f.context, sessionId: "another-agent" }), /Unknown terminal/);
  const waiting = f.runtime.execute(read, f.context);
  await assert.rejects(f.runtime.execute({ ...read, command: "input\n", is_input: true }, f.context), /active call/);
  await waiting;
  const closed = await f.runtime.execute({ ...read, close: true }, f.context);
  assert.equal(closed.status, "closed");
  await assert.rejects(f.runtime.execute({ ...read, command: "input\n", is_input: true }, f.context), /ended/);
  f.runtime.dispose(); f.runtime.dispose();
  await assert.rejects(f.runtime.execute(read, f.context), /runtime has closed/);
});

test("cancellation terminates the terminal, but a rejected offset sends no input", async t => {
  const f = await fixture(t);
  const first = await f.start("setInterval(() => {}, 1000)", 0);
  await assert.rejects(f.runtime.execute({ terminal_id: first.terminal_id, command: "input\n", is_input: true, offset: 9999 }, f.context), /offset is beyond/);
  const controller = new AbortController();
  const wait = f.runtime.execute({ terminal_id: first.terminal_id, command: "", wait_ms: 10_000 }, { ...f.context, signal: controller.signal });
  controller.abort();
  await assert.rejects(wait, /abort/i);
  const result = await f.runtime.execute({ terminal_id: first.terminal_id, command: "" }, f.context);
  assert.equal(result.status, "closed");
  assert.equal(result.closeReason, "cancelled");
});

test("idle expiration and terminal limits bound resources, and never silently reopen an ID", async t => {
  let now = 100;
  const f = await fixture(t, { maxTerminals: 2, idleTimeoutMs: 1000, now: () => now });
  const first = await f.start("setInterval(() => {}, 1000)", 0);
  await f.start("setInterval(() => {}, 1000)", 0);
  await assert.rejects(f.start("setInterval(() => {}, 1000)", 0), /limit reached/);
  now += 1001;
  await assert.rejects(f.runtime.execute({ terminal_id: first.terminal_id, command: "" }, f.context), /Unknown terminal/);
  const next = await f.start("console.log('new')", 0);
  assert.notEqual(first.terminal_id, next.terminal_id);
});

test("finite work retains its completion callback across waits and releases it once", async t => {
  const f = await fixture(t);
  let releases = 0;
  const first = await f.start("setTimeout(() => process.exit(0), 300)", 0, { onSettled: async () => { releases++; } });
  assert.equal(releases, 0);
  await f.until(first, r => r.status === "exited");
  assert.equal(releases, 1);
  f.runtime.dispose();
  assert.equal(releases, 1);
  await assert.rejects(f.start("console.log('never')", 0, { onSettled: async () => { releases++; } }), /closed/);
  assert.equal(releases, 2);
});

test("closing immediately after spawn releases every owned process", async t => {
  const f = await fixture(t);
  let settled = 0;
  for (let index = 0; index < 6; index++) {
    const started = await f.start(`
      if (process.platform === 'win32') {
        process.on('SIGHUP', () => {});
        require('node:fs').writeFileSync('child-' + process.pid, '');
      }
      // Bound the lifetime of a leaked fixture well beyond the exit assertion.
      setTimeout(() => {}, 30000);
    `, 0, { onSettled: async () => { settled++; } });
    await f.runtime.execute({ terminal_id: started.terminal_id, command: "", close: true }, f.context);
  }
  f.runtime.dispose();
  const deadline = Date.now() + 10_000;
  while (settled !== 6) {
    assert.ok(Date.now() < deadline, `Only ${settled} immediately closed processes exited`);
    await delay(20);
  }
  // A shell can exit while its foreground job still holds cwd. Some launches
  // are cancelled before JS runs, so verify every PID that reached startup.
  if (process.platform === "win32") {
    for (const name of await readdir(f.context.cwd)) {
      const match = /^child-(\d+)$/.exec(name);
      if (match) await assertWindowsProcessExited(Number(match[1]));
    }
  }
});

async function assertWindowsProcessExited(pid: number) {
  const deadline = Date.now() + 3000;
  while (true) {
    try { process.kill(pid, 0); }
    catch (error) {
      assert.equal((error as NodeJS.ErrnoException).code, "ESRCH");
      return;
    }
    assert.ok(Date.now() < deadline, `Terminal child ${pid} is still running`);
    await delay(20);
  }
}

test("closing a Windows terminal stops a foreground job that ignores hangup", { skip: process.platform !== "win32" }, async t => {
  const f = await fixture(t);
  const first = await f.start(`
    process.on('SIGHUP', () => {});
    console.log('CHILD_PID=' + process.pid + ' READY');
    setTimeout(() => {}, 30000);
  `);
  const child = await f.until(first, (_, output) => /CHILD_PID=\d+ READY/.test(output));
  const pid = Number(/CHILD_PID=(\d+)/.exec(child.output)![1]);
  assert.doesNotThrow(() => process.kill(pid, 0));
  const closed = await f.runtime.execute({ terminal_id: first.terminal_id, command: "", close: true }, f.context);
  assert.equal(closed.status, "closed");
  await assertWindowsProcessExited(pid);
});

test("Ctrl-C reaches the program as input without destroying the terminal", async t => {
  const f = await fixture(t);
  const first = await f.start("process.on('SIGINT', () => console.log('INTERRUPTED')); console.log('READY'); setInterval(() => {}, 1000)");
  await f.until(first, (_, out) => out.includes("READY"));
  const interrupted = await f.runtime.execute({ terminal_id: first.terminal_id, command: "\u0003", is_input: true }, f.context);
  assert.equal((await f.until(interrupted, (_, out) => out.includes("INTERRUPTED"))).result.status, "running");
});

test("disposal kills an interactive foreground child even when it ignores hangup", { skip: process.platform === "win32" }, async t => {
  const f = await fixture(t);
  const script = join(f.context.cwd, "foreground.cjs");
  await writeFile(script, "process.on('SIGHUP', () => {}); console.log('CHILD_PID=' + process.pid); setInterval(() => {}, 1000)");
  const shell = await f.runtime.execute({ command: "/bin/bash --noprofile --norc -i" }, f.context);
  const child = await f.until(await f.runtime.execute({ terminal_id: shell.terminal_id, is_input: true, command: `"${process.execPath}" "${script}"\n` }, f.context), (_, output) => /CHILD_PID=\d+/.test(output));
  const pid = Number(/CHILD_PID=(\d+)/.exec(child.output)![1]);
  t.after(() => { try { process.kill(pid, "SIGKILL"); } catch { /* Already gone. */ } });
  f.runtime.dispose();
  const deadline = Date.now() + 5000;
  while (true) {
    const result = spawnSync("/bin/ps", ["-p", String(pid), "-o", "stat="], { encoding: "utf8" });
    if (result.status !== 0 || result.stdout.trim().startsWith("Z")) break;
    assert.ok(Date.now() < deadline, "Owned foreground job must stop on disposal");
    await delay(10);
  }
});


test("VT sequences never leak into output when PTY events or pages split their payload", () => {
  const sequence = "A\x1b[31mB\x1b[0m\x1b]0;private title\x07C\x1bPprivate data\x1b\\😀DONE";
  for (let width = 1; width <= sequence.length; width++) {
    const stream = new TerminalTextStream();
    let text = '';
    for (let offset = 0; offset < sequence.length; offset += width) text += stream.write(sequence.slice(offset, offset + width));
    assert.equal(text, 'ABC😀DONE', `PTY chunk size ${width}`);
  }
});
