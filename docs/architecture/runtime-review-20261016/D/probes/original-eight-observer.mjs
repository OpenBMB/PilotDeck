import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {dirname, resolve} from "node:path";
import {fileURLToPath, pathToFileURL} from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const fixture = resolve(root, "tests/agent/modules/D-sidecar-unknown-failures.spec.ts");
const output = resolve(here, "../artifacts/original-eight-observed-assertions");
const original = await readFile(fixture, "utf8");
const modes = ["recovered incomplete", "recovered unknown", "recovery unavailable", "execute send failed",
  "acceptance lost", "reconciliation failed", "unknown write failed", "terminal write failed"];
if (process.argv[2] === "--query") {
  const target = resolve(output, "fresh-process-query.json");
  assert(!existsSync(target));
  const report = JSON.parse(await readFile(resolve(output, "result.json"), "utf8"));
  assert.equal(await readFile(resolve(output, "fixture.ts"), "utf8"), original);
  assert.deepEqual(report.rows.map(row => row.mode), modes);
  for (const row of report.rows) {
    assert.equal(row.assertion.code, "ERR_ASSERTION");
    assert.equal(row.assertion.message, "Missing expected rejection.");
    assert.deepEqual(row.assertion.expected, {code: "AGENT_LOOP_RESULT_UNKNOWN"});
    assert.equal(row.turns.length, 1);
    assert.equal(row.turns[0].type, "error");
    assert.equal(row.turns[0].errors[0].code, "agent_invalid_state");
    assert.equal(row.completed.length, 1);
    assert.equal(row.completed[0].result.type, "error");
    assert.equal(row.executeCount, row.mode.startsWith("recover") ? 0 : 1);
    assert.equal(row.sourceFixtureAssertionsReplaced, false);
    assert.equal(row.cleanupError, null);
    assert.equal(row.ledgerCalls[0].method, "recover");
    assert.equal(row.ledgerCalls.some(call => call.method === "accept"), ["reconciliation failed", "unknown write failed", "terminal write failed"].includes(row.mode));
  }
  const unavailable = report.rows.find(row => row.mode === "recovery unavailable");
  assert.equal(unavailable.ledgerCalls[0].error.message, "ledger unavailable");
  assert.equal(unavailable.executeCount, 0);
  const reconciliation = report.rows.find(row => row.mode === "reconciliation failed");
  assert(reconciliation.ledgerCalls.some(call => call.method === "reconcile" && call.error?.message === "status unavailable"));
  assert.match(reconciliation.turns[0].errors[0].message, /connection closed/);
  assert.equal(report.rows.find(row => row.mode === "unknown write failed").ledgerCalls.filter(call => call.method === "resultUnknown").length, 2);
  assert.equal(report.rows.find(row => row.mode === "terminal write failed").ledgerCalls.filter(call => call.method === "terminal").length, 2);
  assert.throws(() => process.kill(report.pid, 0), error => error.code === "ESRCH");
  const result = {pid: process.pid, node: process.version, observerPid: report.pid, originalAssertionsFailed: 8,
    hostErrorTurns: 8, preExecuteRefusals: 3, acceptedCases: 3, sourceFixtureUnchanged: true,
    limitation: "Original synthetic fixture with delegating observation only; in-memory transcript/stub ledger, no real provider or durable recovery"};
  await writeFile(target, JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result, null, 2));
} else {
  assert(!existsSync(output));
  await mkdir(output);
  await writeFile(resolve(output, "fixture.ts"), original);
  const tasks = [];
  const rows = [];
  const audit = {tasks, current: null,
    observeLedger(ledger, calls) {
      return new Proxy(ledger, {get(target, property, receiver) {
        const value = Reflect.get(target, property, receiver);
        if (typeof value !== "function") return value;
        return (...args) => {
          const entry = {method: property, args: structuredClone(args)};
          calls.push(entry);
          try {
            const result = Reflect.apply(value, target, args);
            entry.returned = result === undefined ? "undefined" : structuredClone(result);
            return result;
          } catch (error) {entry.error = {name: error.name, code: error.code ?? null, message: error.message}; throw error;}
        };
      }});
    },
  };
  globalThis.__dOriginalEight = audit;
  let source = original.replace('import test from "node:test";', 'const audit = globalThis.__dOriginalEight; const test = (name, run) => audit.tasks.push({name, run});');
  const replaceOnce = (needle, replacement) => {
    assert.equal(source.split(needle).length, 2, `Fixture anchor mismatch: ${needle}`);
    source = source.replace(needle, replacement);
  };
  replaceOnce("    const factory = createAgentLoopSidecarRuntimeFactory({", "    const ledgerCalls = [];\n    const observedLedger = audit.observeLedger(ledger, ledgerCalls);\n    const factory = createAgentLoopSidecarRuntimeFactory({");
  replaceOnce("transportContext: { operationLedger: ledger }", "transportContext: { operationLedger: observedLedger }");
  replaceOnce("    const events = [];", "    const events = [];\n    audit.current = {mode, transcript, session, events, ledgerCalls, executeCount: () => executeCalls};");
  assert(source.includes('await assert.rejects(async () => {'));
  assert(source.includes('}, { code: "AGENT_LOOP_RESULT_UNKNOWN" });'));
  source = source.replace(/from "(\.\.[^"]+)"/g, (_, relative) => `from ${JSON.stringify(pathToFileURL(resolve(dirname(fixture), relative.replace(/\.js$/, ".ts"))).href)}`);
  await writeFile(resolve(output, "observed-fixture.ts"), source);
  const compiled = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}}).outputText;
  try {
    await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);
    assert.equal(tasks.length, 8);
    for (const task of tasks) {
      audit.current = null;
      let assertion = null;
      try {await task.run();} catch (error) {
        assertion = {name: error.name, code: error.code, message: error.message, expected: error.expected, actual: error.actual ?? null};
      }
      const current = audit.current;
      assert(current, "Fixture failed before observation anchor");
      const row = {mode: current.mode, assertion, executeCount: current.executeCount(), ledgerCalls: current.ledgerCalls,
        completed: structuredClone(current.events.filter(event => event.type === "turn_completed")),
        turns: structuredClone(current.transcript.entries.filter(entry => entry.type === "turn_result").map(entry => entry.result)),
        events: structuredClone(current.events), entries: structuredClone(current.transcript.entries),
        sourceFixtureAssertionsReplaced: false, cleanupError: null};
      try {await current.session.dispose();} catch (error) {row.cleanupError = error.message;}
      rows.push(row);
      await writeFile(resolve(output, `${current.mode.replaceAll(" ", "-")}.json`), JSON.stringify(row, null, 2) + "\n");
    }
    assert.equal(await readFile(fixture, "utf8"), original);
    const report = {pid: process.pid, node: process.version, method: "Original assertion callbacks with test-registration adapter and delegating ledger observer; assertions preserved and expected to fail", rows};
    await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify({pid: process.pid, rows: rows.map(row => ({mode: row.mode, assertion: row.assertion?.message,
      executeCount: row.executeCount, calls: row.ledgerCalls.map(call => call.method), turns: row.turns.map(turn => ({type: turn.type, errors: turn.errors}))}))}, null, 2));
  } finally {delete globalThis.__dOriginalEight;}
}
