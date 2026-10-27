import assert from "node:assert/strict";
import fs from "node:fs";
import { retainedEvidence } from "./W2-reference-archive-fs.mjs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation";
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const runs = [66, 67].map(n => read(`${base}/owned-group-linux-${n}/run.json`));
const final = runs[1];
const currentDrift = final.candidateFiles.filter(file => !fs.readFileSync(file).equals(fs.readFileSync(path.join(final.candidate, file))));
const w3Paths = ["src/tool/execution-world/DetachedShellPort.ts", "src/tool/execution-world/ExecutionWorldBundle.ts"];
assert.ok(w3Paths.every(file => !currentDrift.includes(file)));
const code = `const fs=require('fs');const root=${JSON.stringify(final.remote + "/candidate")};const files=${JSON.stringify(final.candidateFiles)};for(const file of files)process.stdout.write(JSON.stringify({file,data:fs.readFileSync(root+'/'+file).toString('base64')})+String.fromCharCode(10));`;
const remote = spawnSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12", "jinan40", "/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node"], { input: code, encoding: "utf8", timeout: 30000, maxBuffer: 40 * 1024 * 1024 });
assert.equal(remote.status, 0);
const returned = remote.stdout.trim().split("\n").map(JSON.parse);
assert.equal(returned.length, final.candidateFiles.length);
const remoteDrift = returned.filter(row => !fs.readFileSync(path.join(final.candidate, row.file)).equals(Buffer.from(row.data, "base64"))).map(row => row.file);
assert.deepEqual(remoteDrift, []);
const compared = [
  ...w3Paths, "src/task/runtime/BackgroundTaskRuntime.ts", "tests/nonfrontend-conformance/W5-linux-task-descendant-2650.spec.ts",
].map(file => ({ file, equal66and67: fs.readFileSync(path.join(runs[0].candidate, file)).equals(fs.readFileSync(path.join(final.candidate, file))), currentEqual67: !currentDrift.includes(file) }));
const summaries = runs.map(run => {
  const log = fs.readFileSync(run.log, "utf8");
  const observation = log.split("\n").find(line => line.startsWith("# W5_2650_OBSERVATIONS "));
  assert.match(log, /^# fail 0$/m);
  return { id: run.id, candidate: run.candidate, counts: run.counts, diagnostics: run.diagnostics, observation: JSON.parse(observation.slice("# W5_2650_OBSERVATIONS ".length)) };
});
assert.equal(summaries[0].observation.afterPublicStop, true);
assert.equal(summaries[0].observation.afterOwnerDispose, false);
assert.equal(summaries[1].observation.afterPublicStop, false);
assert.equal(summaries[1].observation.afterOwnerDispose, false);
const redLog = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r2650-linux-task-descendant-a/test.log";
const red = fs.readFileSync(retainedEvidence(redLog), "utf8");
assert.match(red, /^# pass 0$/m); assert.match(red, /^# fail 1$/m);
assert.match(red, /"afterOwnerDispose":true/); assert.match(red, /W5_2650_OWNED_CLEANUP .*"live":false/);
const result = { w3Paths, finalFiles: final.candidateFiles.length, currentDrift, remoteDrift, compared, summaries,
  originalRed: { log: redLog, retained: true, cleanupConfirmed: true },
  attribution: "run66 W3 world owner fix with original W5 consumer; run67 includes W5 concurrent consumption patch. W5 coverage independent.",
  limits: "Author32pass1macOSskip/types0 not independent counts; Windows excluded; no nsjail" };
fs.writeFileSync(path.join(process.env.TMPDIR, "rq29-correspondence.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
