import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation";
const verification = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/W3/remediation/provider-mapping-verification.json", "utf8"));
const run = verification.run;
const raw = JSON.parse(fs.readFileSync(run.rawReceipt, "utf8"));
assert.equal(run.id, "W3-R-real-provider-mapped-network-64");
assert.equal(run.exit, 0); assert.equal(raw.exit, 0);
assert.equal(run.candidateFiles.length, 72);
const drift = run.candidateFiles.filter(file => !fs.readFileSync(file).equals(fs.readFileSync(path.join(run.candidate, file))));
assert.deepEqual(drift, []);
const log = fs.readFileSync(run.log, "utf8");
assert.match(log, /^# pass 1$/m); assert.match(log, /^# fail 0$/m); assert.match(log, /^# skipped 0$/m);
const result = log.split("\n").filter(line => line.startsWith("# {")).map(line => JSON.parse(line.slice(2))).find(row => row.boundary === "networkFetchBytes");
assert.deepEqual(result, run.safeResult);
assert.equal(result.sends, 1); assert.equal(result.status, 200); assert.equal(result.consumedBytes, 958);
assert.equal(result.terminalEvents, 1); assert.equal(result.failed, false);
assert.equal(result.preabortChecked, true); assert.equal(result.preabortSends, 0); assert.equal(result.retries, 0);
const old = JSON.parse(fs.readFileSync(path.join(base, "real-provider-network-62/run.json"), "utf8"));
assert.equal(old.exit, 1);
const oldLog = fs.readFileSync(old.log, "utf8");
assert.match(oldLog, /"status":401/); assert.match(oldLog, /^# fail 1$/m);
const oldTest = "tests/nonfrontend-conformance/W3-real-network-provider.spec.ts";
assert.ok(fs.readFileSync(oldTest).equals(fs.readFileSync(path.join(old.candidate, oldTest))));
const receipt = { id: run.id, candidate: run.candidate, files: 72, drift, safeResult: result,
  original401: { id: old.id, exit: old.exit, originalTestEqual: true, separateLog: old.log },
  rawProfileCorrection: verification.run.rawProfileCorrection,
  reviewScope: "Author real provider execution reviewed; independent controlled bytes/preabort tests separate; no new provider send" };
fs.writeFileSync(path.join(process.env.TMPDIR, "rq26-correspondence.json"), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt));
