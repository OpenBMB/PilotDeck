import assert from "node:assert/strict";
import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
const report = "docs/plan/nonfrontend-conformance/W2/remediation";
if (process.cwd() !== root) throw new Error("Wrong W2 worktree");
const json = file => JSON.parse(fs.readFileSync(file, "utf8"));
const rows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const scope = json("docs/plan/nonfrontend-conformance/remediation/W2-scope.json");
const clauses = rows(`${report}/clauses.jsonl`), defects = rows(`${report}/defects.jsonl`);
const changes = rows(`${report}/changes.jsonl`), evidence = rows(`${report}/evidence.jsonl`), runs = rows(`${report}/runs.jsonl`);
assert.deepEqual(clauses.map(row => row.id).sort(), [...scope.clause_ids].sort());
assert.deepEqual(defects.map(row => row.id).sort(), [...scope.defect_ids].sort());
assert.equal(new Set(clauses.map(row => row.id)).size, 230);
const classes = new Set(["EXISTING_EVIDENCE", "LOCAL_TEST", "FIX_THEN_TEST", "ENV_BLOCKED", "CONTRACT_DECISION", "NOT_APPLICABLE_WITH_REASON"]);
const classificationCounts = {};
for (const row of clauses) {
  assert.equal(row.whole_clause_pass, false);
  assert.ok(row.subrequirements.length >= 1);
  for (const requirement of row.subrequirements) {
    assert.ok(classes.has(requirement.classification));
    for (const field of ["method_state", "requirement", "assertion", "remaining_obligation", "followup_owner"]) assert.ok(requirement[field], `${row.id} ${field}`);
    classificationCounts[requirement.classification] = (classificationCounts[requirement.classification] ?? 0) + 1;
  }
}
for (const row of changes) assert.ok(scope.write_existing_files.includes(row.file)
  || row.file.startsWith(scope.new_tests_prefix) || row.file.startsWith(`${scope.report_dir}/`), `Outside W2 authorization: ${row.file}`);
const listed = new Set(changes.map(row => row.file));
for (const finding of rows(`${report}/review-findings.jsonl`)) {
  assert.ok(["FIXED_PENDING_REVIEW", "REVIEW_PASS_BOUNDED"].includes(finding.status));
  assert.ok(listed.has(finding.source));
  assert.ok(runs.some(run => run.id === finding.after_run && run.exit === 0));
  for (const id of finding.after_evidence) assert.ok(evidence.some(entry => entry.id === id && entry.run === finding.after_run));
}
const unlistedChanges = scope.write_existing_files.filter(file => {
  const before = path.join(base, "initial/files", file);
  return fs.existsSync(before) && !fs.readFileSync(before).equals(fs.readFileSync(file)) && !listed.has(file);
});
assert.deepEqual(unlistedChanges, []);
const generated = json(path.join(base, "isolated-package03-generated-mapping.json"));
assert.equal(generated.mappings.length, 30);
for (const row of generated.mappings) {
  assert.ok(fs.readFileSync(row.source).equals(fs.readFileSync(row.tracked)), row.tracked);
  const relative = row.tracked.split("/lib/")[1];
  assert.ok(fs.readFileSync(row.source).equals(fs.readFileSync(path.join(generated.installed, "lib", relative))));
}
const evidenceChanges = [];
for (const row of evidence) {
  assert.ok(runs.some(run => run.id === row.run));
  assert.ok(fs.existsSync(row.log));
  const source = fs.readFileSync(path.join(row.candidate, row.file), "utf8").split("\n");
  for (const entry of row.tests) {
    assert.ok(entry.line > 0 && entry.line <= source.length);
    for (const line of entry.assertion_lines) assert.ok(source[line - 1].includes("assert."), `${row.id}:${line}`);
  }
  if (row.relative_import_closure_changed_since_run.length || !row.source_current_equal) evidenceChanges.push({ id: row.id, files: row.relative_import_closure_changed_since_run });
  assert.equal(row.source_current_equal, fs.readFileSync(row.file).equals(fs.readFileSync(path.join(row.candidate, row.file))), `${row.id}: stale correspondence metadata`);
}
const result = { status: evidenceChanges.length ? "AUTHOR_METADATA_VALIDATED_RECORDED_CANDIDATE_ONLY" : "AUTHOR_METADATA_VALIDATED_PENDING_REVIEW", clauses: clauses.length,
  subrequirements: clauses.reduce((sum, row) => sum + row.subrequirements.length, 0), classificationCounts,
  defects: defects.length, changes: changes.length, evidence: evidence.length, generatedOutputsEqual: 30,
  sourceCorrespondence: evidenceChanges.length ? "Listed changed closures retain recorded-snapshot evidence only; no current-candidate PASS inherited" : "Per-test static relative imports equal recorded snapshots; bare/dynamic package semantics explicitly profiled",
  changedSinceRecordedCandidate: evidenceChanges,
  limits: ["Not behavioral proof from metadata", "No independent acceptance", "Shared installed memory package delivery remains open", "Provenance mapping contract and full unified entities/wire remain open"],
  checkedAt: new Date().toISOString() };
fs.writeFileSync(`${report}/validation.json`, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
