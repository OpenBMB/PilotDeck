import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import assert from "node:assert/strict";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const report = "docs/plan/nonfrontend-conformance/W2/remediation";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
const rows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
const equal = (file, candidate) => fs.existsSync(path.join(candidate, file))
  && fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, file)));
const runIds = ["review-w3-session0233-02", "review-w3-validator0233-01", "review-w3-vocabulary0233-01",
  "tool-validator-final0233-02", "plugin-guards0233-02", "continuation0233-types01", "review-w3-alias0233-01"];
const runs = rows(`${report}/runs.jsonl`);
const selected = runIds.map(id => {
  const run = runs.find(row => row.id === id);
  assert.ok(run && run.exit === 0, id);
  const closure = JSON.parse(fs.readFileSync(path.join(run.candidate, "W2-import-closure.json")));
  return { ...run, correspondence: closure.relativeImportClosure.map(file => ({ file, equal: equal(file, run.candidate) })) };
});
const reviewed = ["src/mcp/runtime/SessionMcpRuntimeRegistry.ts", "tests/mcp/D-feature-recovery-lifecycle.spec.ts",
  "tests/nonfrontend-conformance/W2-review-W3-session-retention.spec.ts", "src/tool/protocol/errors.ts",
  "src/tool/protocol/result.ts", "src/tool/protocol/types.ts", "src/tool/index.ts",
  "src/agent/modules/capability/hostToolPort.ts", "src/agent/modules/capability/toolSchedulerAdapter.ts",
  "tests/nonfrontend-conformance/W3-tool-payload-validation.spec.ts"];
const author = rows("docs/plan/nonfrontend-conformance/W3/remediation/runs.jsonl")
  .filter(run => ["W3-R-boundary-final-45", "W3-R-boundary-types-final-46"].includes(run.id))
  .map(run => ({ ...run, correspondence: reviewed.map(file => ({ file,
    present: fs.existsSync(path.join(run.candidate, file)), equal: equal(file, run.candidate) })) }));
assert.equal(author.length, 2);
assert.ok(author.every(run => run.correspondence.every(file => file.equal
  || (!file.present && run.id === "W3-R-boundary-types-final-46"
    && file.file === "tests/nonfrontend-conformance/W2-review-W3-session-retention.spec.ts"))), "reviewed author source drift");
const firstRed = path.join(base, "review-w3-session-retention01/candidate");
assert.ok(equal("tests/nonfrontend-conformance/W2-review-W3-session-retention.spec.ts", firstRed));
const encoder = ["src/model/streaming/streamModel.ts", "tests/nonfrontend-conformance/W2-remediation-encoder-presence.spec.ts"]
  .map(file => ({ file, author_equal: equal(file, path.join(base, "encoder-presence-final01/candidate")),
    reviewer_equal: equal(file, "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/encoder-assembly-review-0203/candidate") }));
assert.ok(encoder.every(file => file.author_equal && file.reviewer_equal));
write(`${report}/reviews/W3/followup-0233.json`, { checkedAt: new Date().toISOString(), selected, author, encoder,
  dispositions: [
    { id: "W2-REV-W3-03", status: "REVIEW_PASS_BOUNDED", original_test_unchanged: true,
      evidence: "review-w3-session0233-02 6/6", boundary: "Failure retains draining, owner and exact errors/shared promises; aggregate preserves failures; healthy cleanup once; only successful drain disposed." },
    { id: "W4-C21/W3-RQ13", status: "REVIEW_PASS_BOUNDED", evidence: ["review-w3-validator0233-01 12/12", "review-w3-vocabulary0233-01 2/2"],
      boundary: "Original18 error union equals baseline AST; original modes; safe integer byte limits, negative opt-out; nested declared payload rejects; opaque data/cause/json/extensions remain opaque; alias names/string timestamps accepted; no clone." },
    { id: "W2-toolResults-consumer", status: "FIXED_PENDING_REVIEW", evidence: ["tool-validator-final0233-02 5/5", "plugin-guards0233-02 4/4", "continuation0233-types01 exit0"],
      boundary: "Shared original validator at external plugin effect reception before property reads; LoopPluginError stop, original results preserved and later plugin skipped; existing lifecycle/permission guards retained. W2 authorship disclosed." },
  ],
  preserved_failures: ["review-w3-session-retention01 0/1", "tool-validator-before0233-01 2/3",
    "plugin-guards0233-01 2/4: message phrase regression, corrected without test change"],
  execution_deviation: "review-w3-session0233-01 shell unquoted alternation started an unintended no-file Node test invocation; interrupted via Ctrl-C; no receipt/no result claimed; pgrep confirmed no matching runner before corrected02. Directory retained.",
  limits: "Named local profiles only; real stdio old scenario not rerun. W3 capability fixture42 cardinality failures remain W3-RQ15 test-owner work. W4/W6 consumer and full production barriers remain owner work; no whole-clause acceptance.",
  whole_clause_pass: false });
const findings = rows(`${report}/review-findings.jsonl`).map(finding => finding.id === "W1-COORD-10" ? {
  ...finding, status: "REVIEW_PASS_BOUNDED",
  independent_review: "W1-COORD-10-REVIEW-0203; encoder-assembly-review-0203 strict build67/67; reviews/W2/continuation-0203.md and verification-0203.json; current producer/test equal both candidates",
} : finding);
fs.writeFileSync(`${report}/review-findings.jsonl`, findings.map(row => JSON.stringify(row)).join("\n") + "\n");
const coordination = rows(`${report}/coordination-requests.jsonl`);
if (!coordination.some(row => row.id === "W2-COORD-18")) {
  coordination.push({ id: "W2-COORD-18", owner: "W1 independent reviewer/coordinator", status: "FIXED_PENDING_REVIEW",
    responds_to: "02:33 W3-RQ12/RQ13; W4-C21", paths: ["src/agent/loop/plugins/LoopPluginRuntime.ts"],
    issue: "W3 session MCP new03 and original Tool validator independently REVIEW_PASS_BOUNDED; W2 consumer uses shared assertPilotDeckToolResults before property reads, no copied enums. New W2 code requires independent reviewer; malformed action/generator stop and preserve original results, identity/lifecycle/permission guards and one-shot plan authority pass. Host ToolExecution now validates before applyTrustedPlanModeResults, so hostAdapters needs no duplicate validation. W1 encoder accepted; historical16/17 pending text superseded only for named fixes.",
    evidence: ["reviews/W3/followup-0233.json", ...runIds], cross_chat_message_sent: false });
  fs.writeFileSync(`${report}/coordination-requests.jsonl`, coordination.map(row => JSON.stringify(row)).join("\n") + "\n");
}
console.log(JSON.stringify({ runs: selected.map(run => ({ id: run.id, drift: run.correspondence.filter(file => !file.equal).map(file => file.file) })), authorDrift: 0, encoderEqual: true }));
