import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import ts from "typescript";

const entries = process.argv.slice(2);
const pattern = process.env.W2_LINUX_PATTERN ?? "Router cleanup|Router stops admission|admitted-id handle|pipeline migration|failed migration|memory root|memory selector|router tuple|spill tuple";
assert.match(pattern, /^[a-zA-Z0-9| .,()-]+$/);
assert.ok(entries.length);
const local = path.dirname(process.env.TMPDIR);
const remote = `/data2/liyishan/pilotdeck-nonfrontend-W2/${path.basename(local)}`;
assert.match(remote, /^\/data2\/liyishan\/pilotdeck-nonfrontend-W2\/[a-zA-Z0-9-]+$/);
const node = "/home/liyishan/.local/share/pilotdeck-node/node-v22.13.0-linux-x64/bin/node";
const deps = "/data2/liyishan/PilotDeck-OpenBMB/node_modules";
const files = new Set(["package.json", "tsconfig.json"]);
const bare = new Set();
function visit(file) {
  if (files.has(file)) return;
  assert.ok(!path.isAbsolute(file) && !file.startsWith("../"));
  files.add(file);
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const walk = item => {
    if ((ts.isImportDeclaration(item) || ts.isExportDeclaration(item)) && item.moduleSpecifier && ts.isStringLiteral(item.moduleSpecifier)) {
      const spec = item.moduleSpecifier.text;
      if (spec.startsWith(".")) {
        const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        const target = [base, base.replace(/\.js$/, ".ts"), base.replace(/\.js$/, ".tsx"), `${base}.ts`, `${base}/index.ts`].find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
        if (target) visit(target);
      } else if (!spec.startsWith("node:")) bare.add(spec);
    }
    ts.forEachChild(item, walk);
  };
  walk(source);
  const packageFile = path.join(path.dirname(file), "package.json");
  if (fs.existsSync(packageFile)) files.add(packageFile);
}
entries.forEach(visit);
const candidate = path.join(local, "linux-source");
for (const file of files) {
  fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
  fs.copyFileSync(file, path.join(candidate, file));
}
const manifest = { entries, pattern, files: [...files], bareImports: [...bare].sort(), remote, node, deps,
  scope: "Static relative closure, exact transferred bytes; existing Linux bare packages read-only. No credentials/configuration transferred." };
fs.writeFileSync(path.join(local, "linux-manifest.json"), JSON.stringify(manifest, null, 2));
const archive = path.join(local, "linux-source.tar");
execFileSync("tar", ["-cf", archive, "-C", candidate, ...files], { maxBuffer: 1024 * 1024 });
const ssh = command => execFileSync("ssh", ["-o", "BatchMode=yes", "-o", "ConnectTimeout=12", "jinan40", command], { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
ssh(`mkdir -p /data2/liyishan/pilotdeck-nonfrontend-W2 && mkdir ${remote} && mkdir ${remote}/candidate ${remote}/tmp ${remote}/home`);
execFileSync("scp", ["-q", archive, `jinan40:${remote}/source.tar`]);
ssh(`tar -xf ${remote}/source.tar -C ${remote}/candidate && ln -s ${deps} ${remote}/candidate/node_modules`);
const returned = execFileSync("ssh", ["-o", "BatchMode=yes", "jinan40", `tar -cf - -C ${remote}/candidate ${[...files].join(" ")}`], { maxBuffer: 32 * 1024 * 1024 });
const returnedArchive = path.join(local, "linux-returned.tar");
fs.writeFileSync(returnedArchive, returned);
const returnedSource = path.join(local, "linux-returned");
fs.mkdirSync(returnedSource);
execFileSync("tar", ["-xf", returnedArchive, "-C", returnedSource]);
for (const file of files) assert.ok(fs.readFileSync(path.join(candidate, file)).equals(fs.readFileSync(path.join(returnedSource, file))), `Transferred candidate differs: ${file}`);
const inventory = ssh(`${node} -p 'JSON.stringify({platform:process.platform,arch:process.arch,node:process.version,tsx:require("${deps}/tsx/package.json").version,typescript:require("${deps}/typescript/package.json").version})'`);
fs.writeFileSync(path.join(local, "linux-runtime.json"), inventory);
const result = spawnSync("ssh", ["-o", "BatchMode=yes", "jinan40",
  `cd ${remote}/candidate && HOME=${remote}/home TMPDIR=${remote}/tmp PILOT_HOME=${remote}/home ${node} --import tsx --test --test-concurrency=1 --test-timeout=120000 --test-name-pattern='${pattern}' ${entries.join(" ")} > ${remote}/output.log 2>&1; result=$?; cat ${remote}/output.log; exit $result`],
{ encoding: "utf8", timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
fs.writeFileSync(path.join(local, "linux-output.log"), (result.stdout ?? "") + (result.stderr ?? ""));
const receipt = { ...manifest, startedCandidateCorrespondence: "All transferred files returned and byte-equal before execution", runtime: JSON.parse(inventory),
  exit: result.status, signal: result.signal, sourceCount: files.size,
  summary: (result.stdout ?? "").split("\n").filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)),
  profile: "Linux source closure; private HOME/TMPDIR/PILOT_HOME; sequential worker1; existing bare dependencies; no real provider or shared writes" };
fs.writeFileSync(path.join(local, "linux-receipt.json"), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify(receipt, null, 2));
process.exitCode = result.status ?? 1;
