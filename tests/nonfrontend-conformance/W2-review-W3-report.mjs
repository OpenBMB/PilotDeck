import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import ts from "typescript";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
if (process.cwd() !== root) throw new Error("Wrong W2 worktree");
const report = "docs/plan/nonfrontend-conformance/W2/remediation/reviews/W3";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022";
const rows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const runs = rows("docs/plan/nonfrontend-conformance/W2/remediation/runs.jsonl");
const ids = ["review-w3-original01", "review-w3-plan02", "review-w3-retention01", "review-w3-supplements01"];
fs.mkdirSync(report, { recursive: true });
const selected = ids.map(id => {
  const run = runs.find(row => row.id === id);
  if (!run) throw new Error(id);
  const closure = JSON.parse(fs.readFileSync(path.join(run.candidate, "W2-import-closure.json")));
  const files = closure.relativeImportClosure.map(file => ({ file,
    equal: fs.readFileSync(file).equals(fs.readFileSync(path.join(run.candidate, file))),
    ...(fs.readFileSync(file).equals(fs.readFileSync(path.join(run.candidate, file))) ? {} : {
      limit: "Result applies to recorded snapshot only. Later source changes do not inherit this run." }) }));
  const tests = [];
  for (const file of closure.entries.filter(file => /spec\.[cm]?[jt]s$/.test(file))) {
    const ast = ts.createSourceFile(file, fs.readFileSync(path.join(run.candidate, file), "utf8"), ts.ScriptTarget.Latest, true);
    const walk = node => {
      if (ts.isCallExpression(node) && node.expression.getText(ast) === "test") {
        const assertions = [];
        const visit = node => {
          if (ts.isCallExpression(node) && node.expression.getText(ast).startsWith("assert.")) assertions.push(ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1);
          ts.forEachChild(node, visit);
        };
        visit(node);
        tests.push({ file, title: node.arguments[0]?.getText(ast), line: ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1, assertions });
      }
      ts.forEachChild(node, walk);
    };
    walk(ast);
  }
  return { ...run, files, tests, limit: "Static relative closure captured before execution; selected name pattern and original TAP define executed tests. Bare/dynamic package resolution remains profile-specific." };
});
fs.writeFileSync(`${report}/runs-and-candidates.json`, JSON.stringify(selected, null, 2) + "\n");
const scope = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/remediation/W3-scope.json"));
const clauses = rows("docs/plan/nonfrontend-conformance/W3/remediation/clauses.jsonl");
if (JSON.stringify(clauses.map(row => row.id).sort()) !== JSON.stringify([...scope.clause_ids].sort())) throw new Error("W3 clause mismatch");
const review = clauses.map(row => ({ id: row.id, author_status: row.status,
  whole_clause_pass: false, independent_status: /^(mcp|execution-world)\//.test(row.id) && /\/(LIFE|RUNTIME|CALL|CONF|UNI-07)$/.test(row.id)
    ? "REVIEW_FINDINGS_BLOCK_WHOLE_CLAUSE_ACCEPTANCE" : "NAMED_EVIDENCE_ONLY_OPEN_OBLIGATIONS_RETAINED",
  subrequirements: row.subrequirements.map(sub => ({ id: sub.id, category: sub.category,
    requirement: sub.requirement, evidence: sub.evidence, remaining_obligation: sub.remaining_obligation,
    follow_up_owner: sub.follow_up_owner,
    review: sub.category === "CONTRACT_DECISION" && /\/(MAN|TYPES|WIRE|LIFE|RUNTIME|UNI-04)$/.test(row.id)
      ? "EXECUTABLE_OWNER_WORK_REMAINS: actual composition, validation, rollback, lifecycle and wire checks follow existing contract; require owner allocation/profile, not necessarily a new product decision. Named local evidence alone does not close them."
      : "Original owner/method and named evidence reviewed; not whole-clause acceptance. Contract/environment labels do not make executable production composition or wire work optional." })) }));
fs.writeFileSync(`${report}/clauses.jsonl`, review.map(row => JSON.stringify(row)).join("\n") + "\n");
const memoryCandidate = path.join(base, "W6/remediation/repair12");
const memoryFiles = ["tests/nonfrontend-conformance/W6-remediation-memory-installed.spec.mjs",
  "src/cli/ProjectMemoryBundle.ts", "src/context/memory/createEdgeClawMemoryProviderFromConfig.ts", "src/context/memory/EdgeClawMemoryProvider.ts"];
const w2Scope = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/remediation/W2-scope.json"));
memoryFiles.push(...w2Scope.write_existing_files.filter(file => file.includes("/edgeclaw-memory-core/lib/")));
const memory = { foreignOwner: "W6", run: "settings-memory12", overallExit: 1, overallCounts: "26 pass / 1 settings failure",
  selectedTest: "ProjectMemoryBundle consumes installed tracked lib and forwards host execution without an SDK fallback",
  selectedResult: "ok 1", candidate: memoryCandidate, log: path.join(base, "W6/remediation/settings-memory12.log"),
  receiptSource: "docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl",
  files: memoryFiles.map(file => ({ file, equal: fs.readFileSync(file).equals(fs.readFileSync(path.join(memoryCandidate, file))) })),
  profile: "W6 darwin/arm64 Node22 installed @pilotdeck/protocols current-consumer; loader resolves its nested tracked memory dependency; disposable ProjectMemoryBundle; local host delegate, no SDK fallback",
  limits: "Installed tracked lib comparison, execution identity, preabort zero callback, repeated shared dispose only; not shared workspace node_modules refresh, not all current consumer files or platform certification." };
fs.writeFileSync("docs/plan/nonfrontend-conformance/W2/remediation/W6-installed-memory-evidence.json", JSON.stringify(memory, null, 2) + "\n");
for (const file of ["findings.md", "remediation/defects.jsonl", "remediation/clauses.jsonl", "remediation/handoff.md", "remediation/completion-audit.json"]) {
  const target = path.join(report, "read-candidate", file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join("docs/plan/nonfrontend-conformance/W3", file), target);
}
console.log(JSON.stringify({ clauses: review.length, subrequirements: clauses.reduce((n, row) => n + row.subrequirements.length, 0),
  runs: selected.map(run => ({ id: run.id, exit: run.exit, drift: run.files.filter(file => !file.equal) })),
  memoryDrift: memory.files.filter(file => !file.equal) }));
