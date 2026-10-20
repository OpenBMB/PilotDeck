const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const localRoot = process.argv[2];
assert.ok(localRoot);
const manifest = JSON.parse(fs.readFileSync(path.join(localRoot, "manifest.json")));
const artifacts = path.join(localRoot, "artifacts");
const gateway = JSON.parse(fs.readFileSync(path.join(artifacts, "gateway-cancellation.json")));
const readStage = stage => fs.readFileSync(path.join(artifacts, "native-transcript", stage, "chat/a.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
const stages = ["before-abort", "after-cancel-before-close", "before-recovery", "after-recovery", "finally-before-dispose", "finally-after-dispose"];
const snapshots = stages.map(stage => {
  const entries = readStage(stage);
  return { stage, entries: entries.length, rows: entries.filter(e => ["assistant_message", "tool_call", "tool_result", "tool_result_message", "agent_loop_operation_terminal", "step_completed", "turn_result"].includes(e.type)).map(e => ({
    sequence: e.sequence, type: e.type, turnId: e.turnId, outcome: e.outcome,
    toolCallIds: e.call ? [e.call.id] : e.result?.toolCallId ? [e.result.toolCallId] : (e.message?.content || []).filter(b => b.type === "tool_call" || b.type === "tool_result").map(b => b.id || b.toolCallId),
    resultType: e.result?.type, stopReason: e.result?.stopReason,
    rawResults: (e.message?.content || []).filter(b => b.type === "tool_result").map(b => ({ toolCallId: b.toolCallId, type: b.raw?.type, error: b.raw?.error, stdout: b.raw?.data?.stdout })),
  })) };
});
const cancelled = readStage("after-cancel-before-close");
const recovered = readStage("after-recovery");
const oldTurn = cancelled.find(e => e.type === "turn_started").turnId;
const recoveryTurn = recovered.filter(e => e.type === "turn_started")[1].turnId;
const originalResults = cancelled.filter(e => e.type === "tool_result_message").flatMap(e => e.message.content).filter(b => b.type === "tool_result");
assert.equal(originalResults.length, 1);
assert.equal(originalResults[0].toolCallId, "command");
assert.equal(originalResults[0].raw.type, "error");
assert.equal(cancelled.filter(e => e.type === "tool_result").length, 0);
const modelInput = recovered.find(e => e.type === "model_request" && e.turnId === recoveryTurn).request.messages;
const inputBlocks = modelInput.flatMap(m => m.content);
assert.equal(inputBlocks.filter(b => b.type === "tool_call" && b.id === "command").length, 1);
assert.equal(inputBlocks.filter(b => b.type === "tool_result" && b.toolCallId === "command").length, 1);
const recoveryResult = recovered.find(e => e.type === "tool_result" && e.turnId === recoveryTurn).result;
assert.equal(recoveryResult.toolCallId, "command");
assert.equal(recoveryResult.data.stdout, "RECOVERED_ONCE");
assert.equal(recoveryResult.data.exitCode, 0);
assert.equal(gateway.status, "PASS");
assert.deepEqual(gateway.evidenceErrors, []);
assert.equal(gateway.cases[0].hostObservation.counter, "1");
const processText = cp.execFileSync("ssh", ["-o", "BatchMode=yes", "jinan40", "ps -eo pid,ppid,args"], { cwd: process.cwd(), encoding: "utf8" });
const remaining = processText.split("\n").filter(line => /nsjail|pilotdeck-agent-loop-sidecar/.test(line) && (line.includes(manifest.remoteRoot) || line.includes(gateway.temporaryRoot)));
const rootCheck = cp.spawnSync("ssh", ["-o", "BatchMode=yes", "jinan40", `test ! -e ${gateway.temporaryRoot}`], { cwd: process.cwd(), encoding: "utf8" });
assert.equal(rootCheck.status, 0);
assert.deepEqual(remaining, []);
const summary = { checkedAt: new Date().toISOString(), remoteRoot: manifest.remoteRoot, localRoot, oldTurn, recoveryTurn,
  cases: gateway.cases.map(c => ({ caseId: c.caseId, status: c.status })),
  snapshots, originalRawResultEntryCount: 0, originalDurableResultMessageCount: originalResults.length,
  recoveryModelInput: modelInput, recoveryResult, counter: "1", evidenceErrors: [],
  cleanup: { temporaryRoot: gateway.temporaryRoot, removed: true, remainingMatchingProcesses: remaining },
  limitations: ["No cgroup enforcement configured", "Fixture model; real Linux nsjail and stdio sidecar", "One TAP case maps to the original two LIFE IDs; not two independent test executions", "Historical failures retained; not full acceptance"] };
fs.writeFileSync(path.join(artifacts, "native-summary.json"), JSON.stringify(summary, null, 2));
const output = path.resolve("docs/architecture/runtime-review-20261016/D/artifacts/phase1-linux-life-drain-20261020");
fs.mkdirSync(output);
fs.cpSync(artifacts, path.join(output, "artifacts"), { recursive: true });
for (const name of ["manifest.json", "files.txt"]) fs.copyFileSync(path.join(localRoot, name), path.join(output, name));
for (const [source, name] of [["tests/cli/session-sandbox-cancellation.spec.ts", "cancellation-fixture.ts"], ["src/agent/modules/transport/agentLoopSidecarServer.ts", "server-source.ts"], ["tests/tool/D-native-transcript-evidence.ts", "evidence-helper.ts"]]) {
  const bytes = cp.execFileSync("tar", ["-xOf", path.join(localRoot, "source.tgz"), source], { cwd: process.cwd(), maxBuffer: 8e6 });
  fs.writeFileSync(path.join(output, name), bytes);
}
console.log(JSON.stringify({ output, cases: summary.cases, counter: summary.counter, snapshots: snapshots.map(s => ({ stage: s.stage, entries: s.entries })), cleanup: summary.cleanup }, null, 2));
