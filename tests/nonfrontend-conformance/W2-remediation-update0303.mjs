import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import assert from "node:assert/strict";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const report = "docs/plan/nonfrontend-conformance/W2/remediation";
const artifacts = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022";
const readRows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const same = (file, candidate) => fs.existsSync(path.join(candidate, file))
  && fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, file)));
const reviewed = ["src/lsp/runtime/LspService.ts", "src/lsp/provider/NodeStdioLspProvider.ts",
  "src/lsp/runtime/lspObservation.ts", "src/tool/execution/ToolRuntime.ts"];
const author = readRows("docs/plan/nonfrontend-conformance/W3/remediation/runs.jsonl")
  .filter(run => ["W3-R-production-lsp-before-48", "W3-R-production-lsp-final-54", "W3-R-lsp-tool-current-final-55", "W3-R-lsp-propagation-types-final-56"].includes(run.id))
  .map(run => ({ ...run, correspondence: reviewed.map(file => ({ file,
    present: fs.existsSync(path.join(run.candidate, file)), current_equal: same(file, run.candidate) })) }));
assert.equal(author.length, 4);
assert.ok(author.filter(run => run.exit === 0).every(run => run.correspondence.every(file => file.current_equal)));
const originalFiles = ["tests/nonfrontend-conformance/W6-remediation-production-lsp-trace.spec.ts",
  "tests/nonfrontend-conformance/W6-native-lsp-fixture.mjs", "tests/nonfrontend-conformance/W6-trace-query-worker.mjs"];
const originalBase = path.join(artifacts, "W6/remediation/repair99");
const original = originalFiles.map(file => ({ file, current_equal: same(file, originalBase), candidates: author.map(run => ({ id: run.id,
  present: fs.existsSync(path.join(run.candidate, file)), equal_original: fs.existsSync(path.join(run.candidate, file))
    && fs.readFileSync(path.join(originalBase, file)).equals(fs.readFileSync(path.join(run.candidate, file))) })) }));
assert.ok(original.every(file => file.current_equal && file.candidates.filter(row => row.present).every(row => row.equal_original)));
const ids = ["review-w3-production0303-01", "review-w3-lsp-scope0303-01", "review-w3-lsp-scope0303-02", "review-w3-lsp-drain0303-01", "review-w3-lsp-types0303-02"];
const runs = readRows(`${report}/runs.jsonl`);
const selected = ids.map(id => {
  const run = runs.find(row => row.id === id);
  assert.ok(run && run.exit === 0, id);
  const closureFile = path.join(run.candidate, "W2-import-closure.json");
  const closure = fs.existsSync(closureFile) ? JSON.parse(fs.readFileSync(closureFile)).relativeImportClosure : reviewed;
  return { ...run, correspondence: closure.map(file => ({ file, current_equal: same(file, run.candidate) })),
    limit: id === "review-w3-production0303-01" ? "Frozen author54/W6 repair99 original production fixture only; not current W6 combination"
      : "Named local assertions only; scopes01 reviewer test predates matrix expansion, scopes02 and types02 capture final reviewer file" };
});
const w6 = readRows("docs/plan/nonfrontend-conformance/W6/remediation/run-assertions.jsonl")
  .find(run => run.id === "production-combination116");
assert.ok(w6 && w6.exit === 0);
const w6Correspondence = reviewed.map(file => ({ file, equal: same(file, w6.cwd) }));
const before = author.find(run => run.id === "W3-R-production-lsp-before-48");
assert.ok(fs.readFileSync(before.log, "utf8").includes("cold production resolver must read the original LSP facts"));
const payload = { checkedAt: new Date().toISOString(), request: "W3-RQ16 / W6-LSP-PRODUCTION-TRACE-99",
  disposition: "REVIEW_PASS_BOUNDED", findings: [], reviewed, author, original, selected,
  review: {
    sink: "Compatible active turn observation chosen as original delivery parent, with original sink/producer. Incompatible trusted project/workspace/actor or session falls back to captured root. Undefined trusted fields compare exactly in both directions; no ambient scope upgrade.",
    identity: "child derives original boundary operation IDs and parent links; started/terminal share provider operation/entity ID/producer; original call/turn retained. Concurrent session queries have independent ALS sinks, captured observation unchanged.",
    lifecycle: "Before48→after54 diff changes observation selection only; original preparation/pending/active-child drain unchanged. Independently exercised pending replacement and physical child close, success and timeout.",
    production: "Unchanged repair99 fixture in independent author54 copy: local selected factory/model turn, one child/query, exited child, live original started/confirmed event IDs exactly equal cold independent Gateway/SDK paged result. completeness remains incomplete.",
    no_replay: "Four-source diff contains no accept, live query copy, extra persistence store or redispatch; cold query worker constructs independent query host only. Original fixture asserts one child after cold query; source and retained first red inspected.",
    best_effort: "Throwing original active sink increments dropped records but preserves one successful tool execution/result; no business retry or fallback copy to captured sink.",
  },
  foreign_combination: { ...w6, correspondence: w6Correspondence,
    acceptance: "READ_ONLY_FOREIGN_AUTHOR_EVIDENCE_NOT_W2_REEXECUTED", counts_combined_with_review: false },
  limits: ["W2 independent frozen54 production1/1, current local10/10 plus expanded reviewer4/4, drain4/4, focused types02 exit0 are distinct named profiles with overlap; never sum as unique/global coverage",
    "W3 current55 68/68 and types56 are author evidence; not rerun as a broad suite",
    "W6 production-combination1164/4 remains separate current host/SDK combination evidence; no transfer to later candidate without correspondence",
    "Observational incomplete trace is not business recovery, complete history, permission/discovery watermark or full-clause/production acceptance",
    "W2 LoopPluginRuntime consumer assigned W1 independent review, unchanged and not self-accepted here"],
  whole_clause_pass: false, production_acceptance: false };
fs.writeFileSync(`${report}/reviews/W3/followup-0303.json`, JSON.stringify(payload, null, 2) + "\n");
const coordination = readRows(`${report}/coordination-requests.jsonl`);
if (!coordination.some(row => row.id === "W2-COORD-19")) {
  coordination.push({ id: "W2-COORD-19", owner: "coordinator/W3/W6", responds_to: "03:03 W3-RQ16",
    status: "REVIEW_PASS_BOUNDED", paths: reviewed,
    issue: "No actionable finding in original LSP producer trace repair. Independent unchanged repair99/frozen54 fixture1/1; current scope/source10/10; expanded independent scope/concurrency/sink failure4/4; drain4/4; focused types02 exit0. All four production sources equal54/55/56. Original48 red and fixture retained. W6 current combination116 separately read, not mixed into W2 counts; observations incomplete remains explicit. W2 plugin consumer stays W1 reviewer task.",
    evidence: ["reviews/W3/followup-0303.json", ...ids], cross_chat_message_sent: false });
  fs.writeFileSync(`${report}/coordination-requests.jsonl`, coordination.map(row => JSON.stringify(row)).join("\n") + "\n");
}
console.log(JSON.stringify({ disposition: payload.disposition, reviewed_sources_equal: true,
  selected: selected.map(run => ({ id: run.id, exit: run.exit, drift: run.correspondence.filter(file => !file.current_equal).map(file => file.file) })),
  w6_combination: { id: w6.id, correspondence: w6Correspondence, counts_combined: false } }));
