import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation";
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const run = read(`${base}/world-disposal-errors-linux-69/run.json`);
assert.equal(run.candidateFiles.length, 47); assert.equal(run.exit, 0);
const drift = run.candidateFiles.filter(file => !fs.readFileSync(file).equals(fs.readFileSync(path.join(run.candidate, file))));
assert.deepEqual(drift, []);
const code = `const fs=require('fs');const root=${JSON.stringify(run.remote + "/candidate")};const files=${JSON.stringify(run.candidateFiles)};for(const file of files)process.stdout.write(JSON.stringify({file,data:fs.readFileSync(root+'/'+file).toString('base64')})+String.fromCharCode(10));`;
const remote = spawnSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12", "jinan40", "/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node"], { input: code, encoding: "utf8", timeout: 30000, maxBuffer: 8 * 1024 * 1024 });
assert.equal(remote.status, 0);
const returned = remote.stdout.trim().split("\n").map(JSON.parse);
assert.equal(returned.length, 47);
const remoteDrift = returned.filter(row => !fs.readFileSync(path.join(run.candidate, row.file)).equals(Buffer.from(row.data, "base64"))).map(row => row.file);
assert.deepEqual(remoteDrift, []);
const original = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/review-w3-rq29-linux01";
const test = "tests/nonfrontend-conformance/W2-review-W3-owned-group-rq29.spec.ts";
assert.ok(fs.readFileSync(test).equals(fs.readFileSync(path.join(original, "linux-source", test))));
const red = fs.readFileSync(`${original}/linux-output.log`, "utf8");
assert.match(red, /^# pass 5$/m); assert.match(red, /^# fail 1$/m);
const old = read(`${base}/world-disposal-errors-linux-68/run.json`);
assert.equal(old.counts.pass, 16); assert.equal(old.diagnostics.length, 1);
assert.deepEqual(run.diagnostics, []);
const log = fs.readFileSync(run.log, "utf8");
assert.match(log, /^# pass 16$/m); assert.match(log, /^# fail 0$/m);
const result = { id: run.id, candidate: run.candidate, files: 47, drift, remoteDrift, authorCounts: run.counts,
  authorDiagnostics: run.diagnostics, originalRedPreserved: true, reviewerTestUnchanged: true,
  run68Preserved: { counts: old.counts, diagnostics: old.diagnostics.length },
  limits: "Exact run69 profile only; W5 source captured, not independent W5 acceptance; no nsjail or Windows" };
fs.writeFileSync(path.join(process.env.TMPDIR, "rq30-correspondence.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
