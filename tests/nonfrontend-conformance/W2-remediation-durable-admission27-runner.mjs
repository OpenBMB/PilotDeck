import assert from "node:assert/strict";
import fs from "./W2-history-archive-fs.mjs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const workspace = process.cwd();
const root = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/durable-admission27-01";
const frozen = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/provenance-native04/candidate";
const candidate = path.join(root, "candidate");
const freeBytes = () => { const s = fs.statfsSync(workspace); return Number(s.bavail) * Number(s.bsize); };
assert.ok(freeBytes() >= 10 * 1024 ** 3, "Less than10GiB available");
assert.ok(!fs.existsSync(root), "Output already exists");
const production = "src/agent/modules/context/durableContextRuntime.ts";
const author = "tests/nonfrontend-conformance/W2-remediation-native-provenance.spec.ts";
const extra = "tests/nonfrontend-conformance/W2-remediation-durable-admission27.spec.ts";
const reviewer = "tests/nonfrontend-conformance/W1-review-W2-native-provenance27.spec.mjs";
const files = [...JSON.parse(fs.readFileSync(path.join(frozen, "W2-import-closure.json"))).relativeImportClosure, extra, reviewer];
const correspondence = [];
let bytes = 0;
for (const file of files) {
  assert.ok(!path.isAbsolute(file) && !file.split("/").includes(".."));
  const source = path.join([production, extra, reviewer].includes(file) ? workspace : frozen, file);
  const body = fs.readFileSync(source);
  const target = path.join(candidate, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body, { flag: "wx" });
  assert.ok(fs.readFileSync(target).equals(body), file);
  bytes += body.length;
  correspondence.push({ file, source, bytes: body.length, equal: true });
}
assert.ok(fs.readFileSync(path.join(candidate, author)).equals(fs.readFileSync(path.join(workspace, author))));
assert.ok(fs.readFileSync(path.join(candidate, reviewer)).equals(fs.readFileSync(
  "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W1/remediation/review-w2-native27/reviewer.spec.mjs")));
fs.writeFileSync(path.join(candidate, "package.json"), JSON.stringify({ type: "module", private: true }));
fs.symlinkSync(path.join(workspace, "node_modules"), path.join(candidate, "node_modules"), "dir");
for (const dir of ["tmp", "home"]) fs.mkdirSync(path.join(root, dir));
const env = { ...process.env, TMPDIR: path.join(root, "tmp"), PILOT_HOME: path.join(root, "home"), W1_REVIEW27_ROOT: candidate };
delete env.NODE_OPTIONS;
const run = (id, args) => {
  assert.ok(freeBytes() >= 10 * 1024 ** 3, "Less than10GiB available");
  const startedAt = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 ** 2 });
  const output = (result.stdout ?? "") + (result.stderr ?? "");
  const log = path.join(root, `${id}.log`);
  fs.writeFileSync(log, output);
  const receipt = { id, command: [process.execPath, ...args], cwd: candidate, startedAt,
    endedAt: new Date().toISOString(), exit: result.status, signal: result.signal,
    error: result.error?.message, log, summary: output.split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped)/.test(line)) };
  fs.writeFileSync(path.join(root, `${id}.json`), JSON.stringify(receipt, null, 2) + "\n");
  console.log(JSON.stringify(receipt));
  assert.equal(result.status, 0, output.slice(-6000));
};
fs.writeFileSync(path.join(root, "preparation.json"), JSON.stringify({ candidate, frozen, files: files.length, bytes,
  availableBytes: freeBytes(), correspondence, changedProduction: [production],
  reviewerUnchanged: true, originalAuthorUnchanged: true, fullTreeCopy: false, goalToolCalled: false }, null, 2) + "\n");
run("durable-admission27-tests01", ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=30000",
  "--test-name-pattern=native Context|opaque contribution|durable Context|optional native|independent|durable admission", author, reviewer, extra]);
run("durable-admission27-types01", [path.join(workspace, "node_modules/typescript/bin/tsc"), "--noEmit", "--target", "ES2022",
  "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--esModuleInterop", "--skipLibCheck", "--jsx", "react-jsx", "--types", "node", extra, author]);
for (const { file, source } of correspondence) assert.ok(fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(source)), file);
console.log(JSON.stringify({ files: files.length, bytes, correspondenceAfterRun: true, reviewerUnchanged: true }));
