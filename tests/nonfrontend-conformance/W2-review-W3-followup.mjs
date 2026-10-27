import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import assert from "node:assert/strict";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const report = "docs/plan/nonfrontend-conformance/W2/remediation/reviews/W3";
const readRows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const runs = readRows("docs/plan/nonfrontend-conformance/W2/remediation/runs.jsonl");
const authorRuns = readRows("docs/plan/nonfrontend-conformance/W3/remediation/runs.jsonl");
const equal = (file, candidate) => fs.existsSync(path.join(candidate, file))
  && fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, file)));
const selected = ["review-w3-retention02", "review-w3-obligations01", "review-w3-session-retention01", "review-w3-projection01", "continuation0133-types02"].map(id => {
  const run = runs.find(run => run.id === id); assert.ok(run, id);
  const closure = JSON.parse(fs.readFileSync(path.join(run.candidate, "W2-import-closure.json")));
  return { ...run, files: closure.relativeImportClosure.map(file => ({ file, equal: equal(file, run.candidate) })),
    limit: "Recorded candidate; original TAP/name pattern define executed assertions. Later closure changes do not inherit results." };
});
const author = ["W3-R-retention-before-22", "W3-R-lsp-retention-before-28", "W3-R-retention-final-30", "W3-R-retention-types-final-32", "W3-R-lsp-entity-final-35", "W3-R-schema-06"].map(id => {
  const run = authorRuns.find(run => run.id === id); assert.ok(run, id);
  const files = ["src/mcp/runtime/ProjectMcpRuntimeProvider.ts", "src/sandbox/SessionExecutionProvider.ts", "src/lsp/runtime/LspService.ts", "src/lsp/provider/NodeStdioLspProvider.ts", ...(run.testFiles ?? [])];
  return { ...run, correspondence: [...new Set(files)].map(file => ({ file, present: fs.existsSync(path.join(run.candidate, file)), equal: equal(file, run.candidate) })),
    limit: "Author log inspected as named profile only; independent runs above establish current bounded behavior." };
});
const tasks = readRows("docs/plan/nonfrontend-conformance/W3/remediation/local-obligations.jsonl").filter(row => row.owners.includes("W2"));
const groups = [
  { ids: ["W3-OB002", "W3-OB008", "W3-OB012", "W3-OB025", "W3-OB045"], result: "BOUNDED_REVIEW_DELIVERED", evidence: ["review-w3-retention02", "review-w3-plan02", "continuation0133-types02"],
    disposition: "Original tool/permission/abort counterexamples and exact generation/one-shot branches reviewed. W2 applicator authorship remains disclosed; no independent self-acceptance. Actual full production wire, history and turn barriers stay W1/W4/W6." },
  { ids: ["W3-OB007", "W3-OB009"], result: "W2_LOCAL_PROJECTION_EVIDENCE_READY_CROSS_OWNER_BARRIERS_OPEN", evidence: ["review-w3-projection01", "review-w3-obligations01"],
    disposition: "Deduplicated raw result/receipt/Context projection and accepted native-call drain: saved success projection recovery and lost acknowledgement query keep original receipt without second write. Unknown commit fences old Context. Actual full turn committed/settled/delivery.drained ordering and remote reconnect remain W4/W6 production entry work; W2 owned Context/receipt paths have focused local evidence, not whole-chain acceptance." },
  { ids: ["W3-OB034", "W3-OB037"], result: "BOUNDED_REVIEW_DELIVERED_COMPATIBILITY_DECISION_RETAINED", evidence: ["review-w3-obligations01"],
    disposition: "schema-06/current test inspected; cyclic/deep JSON rejected, shared acyclic nodes accepted. Legacy no-$schema patternProperties divergence retained as actual compatibility decision; real channel semantics not inferred." },
  { ids: ["W3-OB053", "W3-OB065"], result: "THREE_NAMED_RETENTION_REPAIRS_REVIEW_PASS_BOUNDED", evidence: ["review-w3-retention02", "continuation0133-types02"],
    disposition: "Original W2 failed-owner tests unchanged pass. Project MCP failed stop blocks replacement and shares error; execution registry retains failed providers/draining and removes healthy owners. New SessionMcpRuntimeRegistry disposed-state finding remains separate and open." },
  { ids: ["W3-OB061"], result: "BOUNDED_TRANSPORT_REVIEW_NEW_LIFECYCLE_FINDING", evidence: ["review-w3-obligations01", "review-w3-session-retention01"],
    disposition: "Real local stdio PID replacement/stop and SSE handshake; streamable HTTP construction/header timeout route only, not full HTTP server integration. Session registry retains failed resource/error but incorrectly marks disposed; W2-REV-W3-03 reproduced0/1. Arbitrary server/install remain unverified." },
  { ids: ["W3-OB072", "W3-OB075"], result: "RF11_AND_ORIGINAL_NATIVE_ENTITY_REVIEW_PASS_BOUNDED", evidence: ["review-w3-retention02", "continuation0133-types02"],
    disposition: "RF11 failed binding retained, query/rebind/replacement blocked, synchronous failure does not skip healthy cleanup, shared original error/promise no retry. Real native child closes; operation/event IDs, authorized pagination, preabort/timeout, eviction and cold unavailability checked. No durable/Gateway/SDK/user-server certification." },
  { ids: ["W3-OB080"], result: "DECLARATION_AND_ROUTE_SOURCE_REVIEW_DELIVERED", evidence: ["continuation0133-types02"],
    disposition: "Read operations JS/.d.mts exports/unions and Agent consumer: shared operation registry selects method/path/allowed fields; host binding supplies identity/space, readOnly and capability gating. Local runtime owns only spawned child and waits close on stop; no live KM backend or universal route acceptance." },
  { ids: ["W3-OB081"], result: "RAW_RESPONSE_VERSUS_CONSUMED_BODY_BOUNDARY_REVIEWED", evidence: ["review-w3-retention02", "continuation0133-types02"],
    disposition: "Original networkFetchResponse holds deadline through consume for bytes/JSON, disallows retry after consuming starts; raw networkFetch returns at headers and detaches budget. Correct reviewed source is src/network/fetch.ts, not the unrelated AgentLoop paths listed by the task. No raw-body deadline claim." },
];
const obligations = tasks.map(task => {
  const group = groups.find(group => group.ids.includes(task.id)); assert.ok(group, task.id);
  return { ...task, review_result: group.result, evidence: group.evidence, disposition: group.disposition, whole_clause_pass: false,
    current_sources: task.paths.map(file => ({ file, readable: fs.existsSync(file) })),
    followup_owner: /OB007|OB009|OB002/.test(task.id) ? "W4/W6 production lifecycle; W1 original durable query; W2 original Context/receipt owner" : "Original W3/domain owner; W2 bounded independent review delivered" };
});
assert.equal(new Set(groups.flatMap(group => group.ids)).size, tasks.length);
fs.writeFileSync(`${report}/followup-0133.json`, JSON.stringify({ selected, author, obligations,
  dispositions: [{ id: "W2-REV-W3-01", status: "REVIEW_PASS_BOUNDED" }, { id: "W2-REV-W3-02", status: "REVIEW_PASS_BOUNDED" }, { id: "W3-RF11", status: "REVIEW_PASS_BOUNDED" }, { id: "W2-REV-W3-03", status: "REQUEST_CHANGES", priority: 2,
    source: "src/mcp/runtime/SessionMcpRuntimeRegistry.ts:96", test: "tests/nonfrontend-conformance/W2-review-W3-session-retention.spec.ts:6", run: "review-w3-session-retention01", requirement: "module-entity-contract.zh.md lifecycle: failed cleanup must not manufacture disposed", observed: "size1 and shared original rejection retained, but state disposed after rejected global dispose", recommendation: "Retain draining/unknown state on failure while preserving original owner, shared rejection and no implicit retry. Update W3-owned old disposed fixture consistently." }],
  whole_clause_pass: false, limits: "Named local native/source profiles only; Linux/Windows/live KM/user MCP/LSP and full production wire/turn/delivery remain open. Original first-red and previous review reports preserved." }, null, 2) + "\n");
console.log(JSON.stringify({ obligations: obligations.length, runs: selected.map(run => ({ id: run.id, exit: run.exit, drift: run.files.filter(file => !file.equal).length })), dispositions: "3 bounded repairs pass;1 new P2" }));
