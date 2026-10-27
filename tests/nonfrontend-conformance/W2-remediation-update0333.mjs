import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import assert from "node:assert/strict";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const report = "docs/plan/nonfrontend-conformance/W2/remediation";
const artifacts = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022";
const rows = file => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
const same = (file, candidate, target = file) => fs.existsSync(path.join(candidate, target))
  && fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, target)));
const three = ["projectedResult.ts", "resultFields.ts", "errors.ts"];
const reviewed = [...three.map(file => `src/tool/protocol/${file}`), "src/tool/protocol/result.ts", "src/tool/index.ts"];
const author = rows("docs/plan/nonfrontend-conformance/W3/remediation/runs.jsonl")
  .filter(run => ["W3-R-projected-tool-final-58", "W3-R-projected-pure-build-59", "W3-R-projected-consumer-types-60"].includes(run.id))
  .map(run => ({ id: run.id, candidate: run.candidate, log: run.log, exit: run.exit, counts: run.counts,
    correspondence: (run.id.endsWith("59") ? three.map(file => ({ file: `src/tool/protocol/${file}`, equal: same(`src/tool/protocol/${file}`, run.candidate, file) }))
      : reviewed.map(file => ({ file, equal: same(file, run.candidate) }))) }));
assert.equal(author.length, 3);
assert.ok(author.every(run => run.exit === 0 && run.correspondence.every(file => file.equal)));
const ids = ["review-w3-projected0333-01", "review-w3-pure0333-01", "review-w3-projected-types0333-01"];
const ledger = rows(`${report}/runs.jsonl`);
const selected = ids.map(id => {
  const run = ledger.find(run => run.id === id); assert.ok(run && run.exit === 0);
  const closure = JSON.parse(fs.readFileSync(path.join(run.candidate, "W2-import-closure.json")));
  return { ...run, correspondence: closure.relativeImportClosure.map(file => ({ file, equal: same(file, run.candidate) })) };
});
const sdk = rows("docs/plan/nonfrontend-conformance/W6/remediation/run-assertions.jsonl").find(run => run.id === "sdk-package128");
assert.ok(sdk && sdk.exit === 0 && sdk.passing_assertions.length === 3);
const sdkSources = three.map(file => ({ file: `src/tool/protocol/${file}`, equal: same(`src/tool/protocol/${file}`, sdk.cwd) }));
assert.ok(sdkSources.every(file => file.equal));
const sdkLog = fs.readFileSync(sdk.log, "utf8");
const installedLine = sdkLog.split("\n").find(line => line.startsWith('# {"installed":'));
assert.ok(installedLine);
const installed = JSON.parse(installedLine.slice(2)).installed;
const installedSources = three.map(file => {
  const map = JSON.parse(fs.readFileSync(path.join(installed, "generated/tool-protocol", file.replace(/\.ts$/, ".js.map"))));
  return { file, original_source_equal: map.sourcesContent.length === 1
    && map.sourcesContent[0] === fs.readFileSync(`src/tool/protocol/${file}`, "utf8") };
});
assert.ok(installedSources.every(file => file.original_source_equal));
const w1Candidate = path.join(artifacts, "W1/remediation/plugin-validator-final-review-0303/candidate");
const w2Candidate = path.join(artifacts, "W2/remediation/tool-validator-final0233-02/candidate");
const pluginFile = "src/agent/loop/plugins/LoopPluginRuntime.ts";
assert.ok(same(pluginFile, w1Candidate) && same(pluginFile, w2Candidate));
const verification = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/W1/remediation/verification-0303.json"));
assert.equal(verification.independentTests.pass, 12);
const output = { checkedAt: new Date().toISOString(), request: "W3-RQ20", disposition: "REVIEW_PASS_BOUNDED", findings: [], reviewed, author, selected,
  pure: JSON.parse(fs.readFileSync(path.join(artifacts, "W2/remediation/review-w3-projected-pure0333-01/verification.json"))),
  review: { shape: "Original Gateway tool_call_finished type requires only type/toolCallId/ok. Existing optional projected fields checked, no full-result reconstruction or new semantic cross-field requirements.",
    opaque: "Frozen cyclic nonarray object data and unknown extensions accepted with same identity; opaque getters never read. Envelope fields remain envelope owner scope.",
    extraction: "Independent differential executes four original pre-extraction AST predicates from fixed scope0303-02 source, comparing count/image/full metadata/PDF/other content against extracted current functions. No local production enum or validator added.",
    vocabulary: "Projection imports original isPilotDeckToolErrorCode; errors.ts is literally unchanged from prior accepted original18-code candidate; all original codes accepted, unknown rejected.",
    source_boundary: "Exact three-source closure checked with TS AST; only projectedResult relative errors/resultFields imports, no dynamic/package deps. ES2022-only types=[] compilation diagnostics0 and child cold emitted ESM acceptance/rejection pass. Public native barrel exports exact same functions." },
  sdk_counterpart: { ...sdk, source_correspondence: sdkSources, installed, installed_source_maps: installedSources,
    disposition: "FOREIGN_W6_AUTHOR_COUNTERPART_ONLY", package_independent_reviewer: "W5", rerun_by_W2: false, counts_combined: false },
  plugin_consumer: { disposition: "REVIEW_PASS_BOUNDED_FIXED_CANDIDATE", independent_owner: "W1", independent_tests: 12,
    source: "docs/plan/nonfrontend-conformance/W1/remediation/reviews/W2/continuation-0303.md", original_source_equal: true,
    frozen_result_source_extraction_review: "Separate W3-RQ20 original-source review here; not a new current full consumer combination run", rerun: false },
  preserved_first_failure: "W3-R-projected-tool-final-57 29pass/1fail new test type syntax diagnostic retained; no runtime regression reproduced; no original evidence overwritten",
  limits: ["Named original validator/source profiles only; W3 author33 not repeated or added to reviewer7", "SDK1283/3 cited only against equal original source/maps; packaging/install independence remains W5",
    "W1 consumer12/12 fixed candidate acceptance consumed without rerun; no global current SDK/host/wire/whole-clause acceptance"], whole_clause_pass: false, production_acceptance: false };
assert.ok(same("src/tool/protocol/errors.ts", w2Candidate));
fs.writeFileSync(`${report}/reviews/W3/followup-0333.json`, JSON.stringify(output, null, 2) + "\n");
const requests = rows(`${report}/coordination-requests.jsonl`);
if (!requests.some(row => row.id === "W2-COORD-20")) {
  requests.push({ id: "W2-COORD-20", owner: "coordinator/W3/W6", responds_to: "03:33 W3-RQ20", status: "REVIEW_PASS_BOUNDED", paths: reviewed,
    issue: "No actionable finding in projected validator and original image/count extraction. Independent7/7, exact pure three-source ES2022 build/cold ESM exit0, focused types exit0; current five paths equal58/60, pure three equal59 and SDK128 original/installed source maps. SDK128 author3/3 separately cited, package W5. W1 plugin consumption12/12 bounded accepted, unchanged implementation and no old rerun.",
    evidence: ["reviews/W3/followup-0333.json", ...ids], cross_chat_message_sent: false });
  fs.writeFileSync(`${report}/coordination-requests.jsonl`, requests.map(row => JSON.stringify(row)).join("\n") + "\n");
}
console.log(JSON.stringify({ disposition: output.disposition, author_source_drift: 0,
  selected: selected.map(run => ({ id: run.id, exit: run.exit, drift: run.correspondence.filter(file => !file.equal).map(file => file.file) })), sdk_sources_equal: true, installed_maps_equal: true, W1_plugin: "bounded12/12" }));
