import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { logCaughtError } from "../../src/session/diagnostics/catchLog.js";
import { readTranscript } from "../../src/session/transcript/TranscriptReader.js";
import { SessionMetadataStore } from "../../src/session/metadata/SessionMetadataStore.js";
import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { isValidCronTimezone } from "../../src/cron/CronTimezone.js";
import { JsonlWorkflowEventStore } from "../../src/workflow/storage/JsonlWorkflowEventStore.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";

test("catch logging uses original correlations, levels and stderr without serializing input", async () => {
  const chunks: string[] = [];
  const stderr = process.stderr.write;
  const stdout = process.stdout.write;
  let stdoutWrites = 0;
  process.stderr.write = ((chunk: unknown) => { chunks.push(String(chunk)); return true; }) as typeof stderr;
  process.stdout.write = (() => { stdoutWrites++; return true; }) as typeof stdout;
  try {
    logCaughtError("abort original operation", new DOMException("secret request", "AbortError"),
      { sessionId: "s", runId: "r", operationId: "o", request: { apiKey: "secret" } }, { expected: true });
    logCaughtError("read optional file", Object.assign(new Error("private file path"), { code: "ENOENT" }), {}, { expected: true });
    logCaughtError("cleanup failed", Object.assign(new Error("Bearer secret"), { code: "EIO" }));
    const rows = chunks.map(line => JSON.parse(line));
    assert.deepEqual(rows.map(row => row.level), ["debug", "debug", "warn"]);
    assert.equal(rows[0].sessionId, "s");
    assert.equal(rows[0].operationId, "o");
    assert.equal(rows[2].error.code, "EIO");
    assert.equal(chunks.join("").includes("secret"), false);
    assert.equal(stdoutWrites, 0);
    const original = new Error("logger failed");
    const logger = { warn() { throw new Error("sink failed"); } };
    assert.throws(() => { try { throw original; } catch (error) {
      logCaughtError("rethrow", error, {}, { logger }); throw error;
    } }, error => error === original);
    const levels: string[] = [];
    logCaughtError("expected probe", new Error("probe"), {}, { expected: true, logger: {
      info() { levels.push("info"); }, warn() { levels.push("warn"); },
    } });
    assert.deepEqual(levels, ["info"]);
  } finally { process.stderr.write = stderr; process.stdout.write = stdout; }
});

test("real reader fallback, queue rejection and timezone probes emit logs without changing outcomes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pilotdeck-catch-log-"));
  const chunks: string[] = [];
  const stderr = process.stderr.write;
  process.stderr.write = ((chunk: unknown) => { chunks.push(String(chunk)); return true; }) as typeof stderr;
  try {
    const path = join(directory, "session.jsonl");
    const missing = await readTranscript(path);
    assert.equal(missing.diagnostics[0]?.code, "transcript_missing");
    await writeFile(path, "{secret malformed input\n");
    assert.equal((await readTranscript(path)).diagnostics[0]?.code, "transcript_line_invalid");
    assert.equal(isValidCronTimezone("Not/A_Timezone"), false);
    const original = Object.assign(new Error("persistence failure"), { code: "ENOENT" });
    const transcript = new InMemoryTranscriptWriter();
    transcript.recordSessionMetadata = async () => { throw original; };
    const metadata = new SessionMetadataStore({ transcript, sessionId: "original-session" });
    await assert.rejects(metadata.saveTitle("private title"), error => error === original);
    await metadata.close();
    const store = new JsonlWorkflowEventStore({ directory });
    await assert.rejects(store.append({ type: "run_completed", runId: "missing-run", ownerId: "owner", createdAt: new Date().toISOString() } as never));
    const rows = chunks.map(line => JSON.parse(line));
    assert.ok(rows.some(row => row.error.code === "ENOENT" && row.level === "debug"));
    assert.ok(rows.some(row => row.error.name === "SyntaxError" && row.level === "warn"));
    assert.ok(rows.some(row => row.operation.includes("isValidCronTimezone") && row.level === "debug"));
    assert.ok(rows.some(row => row.sessionId === "original-session"));
    assert.ok(rows.some(row => row.sessionId === "original-session" && row.error.code === "ENOENT" && row.level === "warn"));
    assert.ok(rows.some(row => row.operation.includes("rejection continuation")));
    assert.equal(chunks.join("").includes("secret malformed input"), false);
    assert.equal(chunks.join("").includes("private title"), false);
  } finally { process.stderr.write = stderr; await rm(directory, { recursive: true, force: true }); }
});

test("error codes and names do not downgrade unexpected persistence or cleanup failures", () => {
  const rows: Array<{ level: string; error: { code?: string; name?: string } }> = [];
  const stderr = process.stderr.write;
  process.stderr.write = ((chunk: unknown) => { rows.push(JSON.parse(String(chunk))); return true; }) as typeof stderr;
  try {
    const missing = Object.assign(new Error("missing"), { code: "ENOENT" });
    logCaughtError("optional existence probe", missing, {}, { expected: true });
    logCaughtError("persist required state", missing);
    logCaughtError("cleanup required state", missing);
    for (const code of ["ENOTDIR", "ESRCH", "ABORT_ERR", "ERR_CANCELED"]) {
      logCaughtError("unexpected operation failure", Object.assign(new Error("failed"), { code }));
    }
    logCaughtError("unexpected timeout", new DOMException("failed", "TimeoutError"));
    logCaughtError("unexpected abort", new DOMException("failed", "AbortError"));
    assert.deepEqual(rows.map(row => row.level), ["debug", ...Array(8).fill("warn")]);
    assert.deepEqual(rows.slice(0, 3).map(row => row.error.code), ["ENOENT", "ENOENT", "ENOENT"]);
  } finally {
    process.stderr.write = stderr;
  }
});

test("file history eviction emits one safe warning and survives a failed warning sink", async () => {
  const warnings: string[] = [];
  for (const [code, sinkThrows] of [["ENOENT", false], ["EIO", true]] as const) {
    const directory = await mkdtemp(join(tmpdir(), "pilotdeck-file-history-"));
    const filePath = join(directory, "tracked.txt");
    const history = new FileHistoryStore({
      backupDir: "/unused", maxSnapshots: 1,
      backupStorage: {
        async read() { return undefined; },
        async write() {},
        async delete() { throw Object.assign(new Error("secret backup path"), { code }); },
      },
      warn(message) {
        warnings.push(message);
        if (sinkThrows) throw new Error("warning sink unavailable");
      },
    });
    try {
      await writeFile(filePath, "before");
      await history.trackEdit(filePath, "old");
      await writeFile(filePath, "after");
      const stderr = process.stderr.write;
      process.stderr.write = ((chunk: unknown) => { warnings.push(String(chunk)); return true; }) as typeof stderr;
      try {
        await history.makeSnapshot("new");
      } finally {
        process.stderr.write = stderr;
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
    assert.deepEqual(history.getState().snapshots.map(snapshot => snapshot.messageId), ["new"]);
  }
  assert.equal(warnings.length, 2);
  const rows = warnings.map(message => JSON.parse(message.slice(message.indexOf("{"))));
  assert.deepEqual(rows.map(row => row.error.code), ["ENOENT", "EIO"]);
  assert.ok(rows.every(row => row.level === "warn"));
  assert.ok(warnings.every(message => !message.includes("secret backup path")));
});
