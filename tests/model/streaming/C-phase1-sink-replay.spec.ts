import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { invocationLogPath, JsonlInvocationLogSink, type InvocationLogRecord } from "../../../src/storage/invocationStorage.js";

function record(sessionId = "session"): InvocationLogRecord {
  return {
    workspaceId: "workspace", sessionId, turnId: "turn", runId: "run", logicalCallId: "call", caller: "agent",
    requestLogId: "request-log", requestId: "request", attempt: 1,
    provider: "test", model: "model", protocol: "openai", stream: true,
    requestBody: "{}", requestBytes: 2, responseBody: "done", responseBytes: 4,
    outcome: "success", responseComplete: true,
    startedAt: "2026-10-19T00:00:00.000Z", completedAt: "2026-10-19T00:00:01.000Z",
  };
}

test("terminal JSON comparison ignores key order and undefined but retains timestamps and scope", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-json-"));
  const config = { root };
  try {
    const sink = new JsonlInvocationLogSink(config);
    const terminal = record();
    await sink.append(terminal);
    const reordered = Object.fromEntries(Object.entries(terminal).reverse()) as InvocationLogRecord;
    await new JsonlInvocationLogSink(config).append({ ...reordered, retryReason: undefined });
    for (const changed of [{ completedAt: "2026-10-19T00:00:02.000Z" }, { startedAt: "2026-10-19T00:00:00.001Z" },
      { turnId: "another-turn" }, { attempt: 2 }]) {
      await assert.rejects(sink.append({ ...terminal, ...changed }), { code: "INVOCATION_CONFLICT" });
    }
    const lines = (await readFile(invocationLogPath(config, "workspace", "session"), "utf8")).trim().split("\n");
    assert.equal(lines.length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("pending replay keeps the original candidate and rejects changed content before terminal publication", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-pending-"));
  const config = { root };
  const terminal = record();
  const staged = { ...terminal, responseBody: undefined, responseBytes: undefined,
    responseComplete: false, completedAt: terminal.startedAt };
  const path = invocationLogPath(config, "workspace", "session");
  const pendingPath = join(path, "..", ".pending", "request-log.json");
  try {
    new JsonlInvocationLogSink(config).stage(staged);
    const before = await readFile(pendingPath, "utf8");
    const sink = new JsonlInvocationLogSink(config);
    sink.stage(structuredClone(staged));
    assert.equal(await readFile(pendingPath, "utf8"), before);
    assert.equal(fs.existsSync(path), false, "an orphan pending record remains unconfirmed");
    assert.throws(() => sink.stage({ ...staged, completedAt: terminal.completedAt }), { code: "INVOCATION_CONFLICT" });
    await assert.rejects(sink.append({ ...terminal, requestBody: "changed" }), { code: "INVOCATION_CONFLICT" });
    assert.equal(fs.existsSync(path), false);
    assert.equal(await readFile(pendingPath, "utf8"), before);
    await sink.append(terminal);
    assert.equal(fs.existsSync(pendingPath), false);
    const published = await readFile(path, "utf8");
    assert.throws(() => sink.stage(staged), { code: "INVOCATION_ALREADY_TERMINAL" });
    assert.equal(fs.existsSync(pendingPath), false);
    await new JsonlInvocationLogSink(config).append(terminal);
    assert.equal(await readFile(path, "utf8"), published);
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const malformed of ["{", `${JSON.stringify(record())}`, "{}\n", `${JSON.stringify(record())}\n{\n`]) {
  test(`invalid invocation journal rejects stage and append for tail ${JSON.stringify(malformed.slice(-5))}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-tail-"));
    const config = { root };
    const path = invocationLogPath(config, "workspace", "session");
    fs.mkdirSync(join(path, ".."), { recursive: true });
    fs.writeFileSync(path, malformed);
    try {
      const sink = new JsonlInvocationLogSink(config);
      assert.throws(() => sink.stage(record()), { code: "INVOCATION_JOURNAL_INVALID" });
      await assert.rejects(sink.append(record()), { code: "INVOCATION_JOURNAL_INVALID" });
      assert.equal(await readFile(path, "utf8"), malformed);
      assert.equal(fs.existsSync(`${path}.lock`), false);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}

test("an existing journal lock stays busy until its owner explicitly releases it", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-busy-"));
  const config = { root };
  const path = invocationLogPath(config, "workspace", "session");
  fs.mkdirSync(join(path, ".."), { recursive: true });
  fs.writeFileSync(`${path}.lock`, "original owner");
  fs.utimesSync(`${path}.lock`, 0, 0);
  try {
    const sink = new JsonlInvocationLogSink(config);
    assert.throws(() => sink.stage(record()), { code: "INVOCATION_JOURNAL_BUSY" });
    await assert.rejects(sink.append(record()), { code: "INVOCATION_JOURNAL_BUSY" });
    assert.equal(fs.readFileSync(`${path}.lock`, "utf8"), "original owner");
    assert.equal(fs.existsSync(path), false);
    fs.unlinkSync(`${path}.lock`);
    await sink.append(record());
    assert.equal((await readFile(path, "utf8")).trim().split("\n").length, 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("legacy fields and conflicting persisted terminals are never guessed or repaired", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-legacy-"));
  const config = { root };
  const path = invocationLogPath(config, "workspace", "session");
  const terminal = record();
  fs.mkdirSync(join(path, ".."), { recursive: true });
  try {
    const { completedAt: _completedAt, ...legacy } = terminal;
    const before = `${JSON.stringify(legacy)}\n`;
    fs.writeFileSync(path, before);
    await assert.rejects(new JsonlInvocationLogSink(config).append(terminal), { code: "INVOCATION_CONFLICT" });
    assert.equal(await readFile(path, "utf8"), before);
    const conflicting = `${JSON.stringify(terminal)}\n${JSON.stringify({ ...terminal, responseBody: "different" })}\n`;
    fs.writeFileSync(path, conflicting);
    await assert.rejects(new JsonlInvocationLogSink(config).append(terminal), { code: "INVOCATION_CONFLICT" });
    assert.equal(await readFile(path, "utf8"), conflicting);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("a malformed pending candidate blocks terminal publication without deleting the candidate", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-invalid-pending-"));
  const config = { root };
  const path = invocationLogPath(config, "workspace", "session");
  const pendingPath = join(path, "..", ".pending", "request-log.json");
  fs.mkdirSync(join(pendingPath, ".."), { recursive: true });
  fs.writeFileSync(pendingPath, "{");
  try {
    const sink = new JsonlInvocationLogSink(config);
    assert.throws(() => sink.stage(record()), { code: "INVOCATION_JOURNAL_INVALID" });
    await assert.rejects(sink.append(record()), { code: "INVOCATION_JOURNAL_INVALID" });
    assert.equal(fs.existsSync(path), false);
    assert.equal(await readFile(pendingPath, "utf8"), "{");
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const operation of ["readFileSync", "appendFileSync", "unlinkSync"] as const) {
  test(`sink ${operation} failure is visible and a retry never duplicates the terminal`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-io-"));
    const config = { root };
    const path = invocationLogPath(config, "workspace", "session");
    const pendingPath = join(path, "..", ".pending", "request-log.json");
    const sink = new JsonlInvocationLogSink(config);
    const terminal = record();
    sink.stage({ ...terminal, responseComplete: false, completedAt: terminal.startedAt });
    const failure = Object.assign(new Error("sink IO failed"), { code: "EIO" });
    const original = fs[operation];
    const mock = t.mock.method(fs, operation, (...args: unknown[]) => {
      if (String(args[0]) === (operation === "unlinkSync" ? pendingPath : path)) throw failure;
      return Reflect.apply(original, fs, args);
    });
    syncBuiltinESMExports();
    try {
      await assert.rejects(sink.append(terminal), error => error === failure);
      assert.equal(fs.existsSync(pendingPath), true);
      assert.equal(fs.existsSync(`${path}.lock`), false);
      mock.mock.restore();
      syncBuiltinESMExports();
      await sink.append(terminal);
      await new JsonlInvocationLogSink(config).append(terminal);
      assert.equal((await readFile(path, "utf8")).trim().split("\n").length, 1);
      assert.equal(fs.existsSync(pendingPath), false);
    } finally {
      mock.mock.restore();
      syncBuiltinESMExports();
      await rm(root, { recursive: true, force: true });
    }
  });
}

test("a fresh invocation sink replays the same terminal without appending it again", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-cold-"));
  const config = { root };
  try {
    const terminal = record();
    await new JsonlInvocationLogSink(config).append(terminal);
    await new JsonlInvocationLogSink(config).append(structuredClone(terminal));
    const lines = (await readFile(invocationLogPath(config, "workspace", "session"), "utf8")).trim().split("\n");
    assert.equal(lines.length, 1);
    assert.deepEqual(JSON.parse(lines[0]!), terminal);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("independent processes replay one terminal and reject conflicting content", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-process-"));
  const config = { root };
  const environment = { ...process.env };
  delete environment.NODE_OPTIONS;
  try {
    const terminal = record();
    await new JsonlInvocationLogSink(config).append(terminal);
    for (const conflict of [false, true]) {
      const result = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "--eval", `
        import assert from "node:assert/strict";
        import { JsonlInvocationLogSink } from ${JSON.stringify(new URL("../../../src/storage/invocationStorage.ts", import.meta.url).href)};
        const sink = new JsonlInvocationLogSink(${JSON.stringify(config)});
        const record = ${JSON.stringify(conflict ? { ...terminal, completedAt: "changed" } : terminal)};
        if (${conflict}) await assert.rejects(sink.append(record), { code: "INVOCATION_CONFLICT" });
        else await sink.append(record);
      `], { env: environment, encoding: "utf8", timeout: 10_000 });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 0, result.stderr);
    }
    const lines = (await readFile(invocationLogPath(config, "workspace", "session"), "utf8")).trim().split("\n");
    assert.equal(lines.length, 1);
    assert.deepEqual(JSON.parse(lines[0]!), terminal);
  } finally { await rm(root, { recursive: true, force: true }); }
});

for (const fresh of [false, true]) {
  test(`invocation sink rejects a conflicting terminal with a fresh instance=${fresh}`, async () => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-C-sink-conflict-"));
    const config = { root };
    try {
      const sink = new JsonlInvocationLogSink(config);
      const terminal = record();
      await sink.append(terminal);
      const path = invocationLogPath(config, "workspace", "session");
      const before = await readFile(path, "utf8");
      const consumer = fresh ? new JsonlInvocationLogSink(config) : sink;
      await assert.rejects(consumer.append({ ...terminal, responseBody: "changed" }));
      assert.equal(await readFile(path, "utf8"), before);
    } finally { await rm(root, { recursive: true, force: true }); }
  });
}
