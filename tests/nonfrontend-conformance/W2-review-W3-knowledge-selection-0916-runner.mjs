import assert from "node:assert/strict";
import fs from "./W2-reference-archive-fs.mjs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const workspace = process.cwd();
const sourceRoot = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/knowledge-selection-0916/candidate";
const root = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/review-w3-knowledge-selection-0916-02";
const candidate = path.join(root, "candidate");
const free = () => { const s = fs.statfsSync(workspace); return Number(s.bavail) * Number(s.bsize); };
assert.ok(free() >= 10 * 1024 ** 3, "Less than10GiB available");
assert.ok(!fs.existsSync(root), "review output already exists");
const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "../files.json")));
const reviewTest = "tests/nonfrontend-conformance/W2-review-W3-knowledge-selection-0916.spec.ts";
let bytes = 0;
const correspondence = [];
for (const file of [...manifest]) {
  assert.ok(!path.isAbsolute(file) && !file.split("/").includes(".."));
  const source = path.join(sourceRoot, file), target = path.join(candidate, file);
  const body = fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body, { flag: "wx" });
  assert.ok(fs.readFileSync(target).equals(body), file);
  bytes += body.length; correspondence.push({ file, source, equal: true, bytes: body.length });
}
const reviewTarget = path.join(candidate, reviewTest), reviewBody = fs.readFileSync(path.join(workspace, reviewTest));
fs.mkdirSync(path.dirname(reviewTarget), { recursive: true }); fs.writeFileSync(reviewTarget, reviewBody, { flag: "wx" });
bytes += reviewBody.length;
// The frozen candidate already supplies its package metadata; preserve it for correspondence.
fs.symlinkSync(path.join(workspace, "node_modules"), path.join(candidate, "node_modules"), "dir");
for (const dir of ["tmp", "home", "output"]) fs.mkdirSync(path.join(root, dir));
const env = { ...process.env, TSX_DISABLE_CACHE: "1", TMPDIR: path.join(root, "tmp"), PILOT_HOME: path.join(root, "home"), PILOT_OUTPUT_DIR: path.join(root, "output"), NO_COLOR: "1" };
delete env.NODE_OPTIONS;
const runs = [];
function run(id, args) {
  assert.ok(free() >= 10 * 1024 ** 3, "Less than10GiB available");
  const log = path.join(root, `${id}.log`), started = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 ** 2 });
  const output = (result.stdout ?? "") + (result.stderr ?? ""); fs.writeFileSync(log, output);
  const receipt = { id, command: [process.execPath, ...args], cwd: candidate, started, ended: new Date().toISOString(), exit: result.status, signal: result.signal, log,
    summary: output.split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped)/.test(line)) };
  fs.writeFileSync(path.join(root, `${id}.json`), JSON.stringify(receipt, null, 2) + "\n"); runs.push(receipt);
  assert.equal(result.status, 0, output.slice(-5000));
}
fs.writeFileSync(path.join(root, "preparation.json"), JSON.stringify({ sourceRoot, candidate, files: manifest.length + 1, bytes, correspondence, reviewerOnly: true, fullTreeCopy: false, currentDriftCheckedAfterRun: false }, null, 2) + "\n");
run("review-w3-knowledge-selection-0916-tests", ["--import", "tsx", "--test", "--test-concurrency=1", "--test-timeout=30000", reviewTest]);
run("review-w3-knowledge-selection-0916-types", [path.join(workspace, "node_modules/typescript/bin/tsc"), "--noEmit", "--target", "ES2022", "--module", "NodeNext", "--moduleResolution", "NodeNext", "--strict", "--skipLibCheck", "--esModuleInterop", "--jsx", "react-jsx", "--types", "node", reviewTest]);
for (const item of correspondence) assert.ok(fs.readFileSync(path.join(candidate, item.file)).equals(fs.readFileSync(item.source)), item.file);
assert.ok(fs.readFileSync(reviewTarget).equals(reviewBody));
const result = { files: manifest.length + 1, bytes, currentSourceCorrespondence: true, reviewerTestUnchanged: true, runs };
fs.writeFileSync(path.join(root, "receipt.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
