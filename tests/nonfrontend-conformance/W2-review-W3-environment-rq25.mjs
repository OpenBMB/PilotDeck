import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation";
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const clang = read(path.join(base, "real-clangd-profile-61/run.json"));
const linux = read(path.join(base, "linux-profile-63/run.json"));
const profiles = [];
for (const receipt of [clang, linux]) {
  const candidate = receipt.candidate ?? receipt.localCandidate;
  const drift = receipt.candidateFiles.filter(file => !fs.readFileSync(file).equals(fs.readFileSync(path.join(candidate, file))));
  assert.deepEqual(drift, []);
  const log = fs.readFileSync(receipt.log, "utf8");
  const count = key => Number([...log.matchAll(new RegExp(`^# ${key} (\\d+)$`, "gm"))].at(-1)?.[1]);
  assert.equal(count("fail"), 0);
  assert.equal(count("pass"), receipt === clang ? 1 : 23);
  assert.equal(count("skipped"), receipt === clang ? 0 : 3);
  assert.equal(receipt.exit, 0);
  profiles.push({ id: receipt.id, candidate, files: receipt.candidateFiles.length, currentDrift: drift,
    counts: { pass: count("pass"), fail: count("fail"), skipped: count("skipped") }, log: receipt.log });
}
const script = `const fs=require('fs');const files=${JSON.stringify(linux.candidateFiles)};const root=${JSON.stringify(linux.cwd)};for(const f of files)process.stdout.write(JSON.stringify({file:f,data:fs.readFileSync(root+'/'+f).toString('base64')})+String.fromCharCode(10));`;
const remote = spawnSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12", "jinan40", "/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node"],
  { input: script, encoding: "utf8", maxBuffer: 40 * 1024 * 1024, timeout: 30000 });
assert.equal(remote.status, 0);
const returned = remote.stdout.trim().split("\n").map(JSON.parse);
assert.equal(returned.length, linux.candidateFiles.length);
const remoteDrift = returned.filter(row => !Buffer.from(row.data, "base64").equals(fs.readFileSync(path.join(linux.localCandidate, row.file)))).map(row => row.file);
assert.deepEqual(remoteDrift, []);
const remoteLog = spawnSync("ssh", ["-o", "BatchMode=yes", "jinan40", `cat ${path.dirname(linux.cwd)}/test.log; readlink ${linux.cwd}/node_modules`], { encoding: "utf8", timeout: 30000 });
assert.equal(remoteLog.status, 0);
assert.ok(remoteLog.stdout.startsWith(fs.readFileSync(linux.log, "utf8")));
assert.equal(linux.namespaceIsolationAcceptance, false);
assert.equal(linux.cgroupAcceptance, false);
assert.equal(linux.windows, "USER_EXCLUDED_NOT_TESTED");
const result = { profiles, remoteDrift, remoteLogEqual: true, dependencyLink: remoteLog.stdout.trim().split("\n").at(-1),
  limits: ["23 native/fixture Linux passes,3 actual nsjail tests skipped", "No namespace/cgroup acceptance", "Windows user-excluded/not tested", "Original provider401 separate, successful-route retry belongs W3"] };
fs.writeFileSync(path.join(process.env.TMPDIR, "W3-rq25-correspondence.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
