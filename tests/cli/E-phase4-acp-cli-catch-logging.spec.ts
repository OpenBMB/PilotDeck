import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { runAcpCli } from "../../src/cli/pilotdeck-acp.js";
import { AcpStdioTransport } from "../../src/adapters/acp/AcpStdioTransport.js";

const unusedGateway = () => ({
  newSession: async () => { throw new Error("unused newSession"); },
  submitTurn: async () => { throw new Error("unused submitTurn"); },
  closeSession: async () => {},
});

test("imported CLI logs original run and root failures and keeps independent causes with no protocol pollution", async t => {
  const root = await mkdtemp(join(tmpdir(), "e-cli-log-")); t.after(() => rm(root, { recursive: true, force: true }));
  const original = new Error("private-root-acquire"); const cleanup = new Error("private-root-release");
  const records: RuntimeRecord[] = []; const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  const output = new PassThrough(); let bytes = ""; output.on("data", chunk => { bytes += chunk; }); let disposals = 0;
  await observation.run(async () => {
    await assert.rejects(runAcpCli({ cwd: root, input: new PassThrough(), output, signals: new EventEmitter(), createRoot: () => ({
      get gateway(): never { throw original; }, prepareAcpSession: async () => { throw new Error("unused"); },
      dispose: async () => { disposals++; throw cleanup; },
    }) }), error => error instanceof AggregateError && error.errors[0] === original && error.errors[1] === cleanup);
  });
  assert.equal(disposals, 1); assert.equal(bytes, "");
  assert.equal(records.filter(row => row.name === "acp.cli.run").length, 1);
  assert.equal(records.filter(row => row.name === "acp.cli.root_release").length, 1);
  assert.equal(JSON.stringify(records).includes("private-root"), false);
});

test("CLI logger and stderr failure cannot replace original imported rejection", async t => {
  const root = await mkdtemp(join(tmpdir(), "e-cli-log-")); t.after(() => rm(root, { recursive: true, force: true }));
  const original = new Error("original"); const write = process.stderr.write;
  const observation = new RuntimeObservation({}, { emit() { throw new Error("logger failed"); } });
  process.stderr.write = (() => { throw new Error("stderr failed"); }) as typeof write;
  try {
    await observation.run(async () => { await assert.rejects(runAcpCli({ cwd: root, createRoot() { throw original; } }), error => error === original); });
  } finally { process.stderr.write = write; }
});

test("signal stop and finally stop diagnostics preserve the same cleanup error and root release", async t => {
  const root = await mkdtemp(join(tmpdir(), "e-cli-log-")); t.after(() => rm(root, { recursive: true, force: true }));
  const original = AcpStdioTransport.prototype.stop; const failure = new Error("private-stop");
  AcpStdioTransport.prototype.stop = function (...args) { return original.apply(this, args).then(() => { throw failure; }); };
  t.after(() => { AcpStdioTransport.prototype.stop = original; });
  const signals = new EventEmitter(); const input = new PassThrough(); const output = new PassThrough();
  let ready!: () => void; const prepared = new Promise<void>(resolve => { ready = resolve; }); let releases = 0;
  output.once("data", () => ready()); const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  await observation.run(async () => {
    const running = runAcpCli({ cwd: root, input, output, signals, createRoot: () => ({
      gateway: unusedGateway() as never, prepareAcpSession: async () => { throw new Error("unused"); }, dispose: async () => { releases++; },
    }) });
    const rejected = assert.rejects(running, error => error === failure);
    input.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: 1 } })}\n`);
    await prepared; signals.emit("SIGTERM"); await rejected;
  });
  assert.equal(releases, 1); assert.equal(records.filter(row => row.name === "acp.cli.signal_stop").length, 1);
  assert.equal(records.filter(row => row.name === "acp.cli.transport_release").length, 1);
});

test("signal received during root acquisition logs interrupted-stop failure without losing exact root release", async t => {
  const root = await mkdtemp(join(tmpdir(), "e-cli-log-")); t.after(() => rm(root, { recursive: true, force: true }));
  const original = AcpStdioTransport.prototype.stop; const failure = new Error("private-early-stop");
  AcpStdioTransport.prototype.stop = function (...args) { return original.apply(this, args).then(() => { throw failure; }); };
  t.after(() => { AcpStdioTransport.prototype.stop = original; });
  let release!: () => void; let entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; }); const acquiring = new Promise<void>(resolve => { entered = resolve; });
  const signals = new EventEmitter(); let releases = 0; const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({}, { emit(record) { records.push(record); } });
  await observation.run(async () => {
    const running = runAcpCli({ cwd: root, input: new PassThrough(), output: new PassThrough(), signals, createRoot: async () => {
      entered(); await gate; return { gateway: unusedGateway() as never, prepareAcpSession: async () => { throw new Error("unused"); }, dispose: async () => { releases++; } };
    } });
    const rejected = assert.rejects(running, error => error === failure);
    await acquiring; signals.emit("SIGINT"); release(); await rejected;
  });
  assert.equal(releases, 1); assert.equal(records.filter(row => row.name === "acp.cli.interrupted_stop").length, 1);
  assert.equal(records.filter(row => row.name === "acp.cli.transport_release").length, 1);
});
