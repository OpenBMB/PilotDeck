import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const output = resolve(dirname(fileURLToPath(import.meta.url)), "../artifacts/world-close-admission-corrected");
const target = resolve(output, "fresh-process-query.json");
assert(!existsSync(target));
const raw = await readFile(resolve(output, "result.json"), "utf8");
const report = JSON.parse(raw);
const before = (a, b) => {
  assert(report.events.indexOf(a) >= 0);
  assert(report.events.indexOf(a) < report.events.indexOf(b));
};
before("foreground-ready", "dispose-called");
before("dispose-called", "during-drain-effect-confirmed");
before("during-drain-effect-confirmed", "foreground-exit-confirmed");
before("foreground-exit-confirmed", "dispose-returned");
before("dispose-returned", "after-dispose-process-effect-confirmed");
before("after-dispose-process-effect-confirmed", "after-dispose-fs-effect-confirmed");
for (const child of report.children) {
  assert.equal(Number(await readFile(resolve(output, child.mode + ".pid"), "utf8")), child.pid);
  assert.equal(await readFile(resolve(output, child.mode + ".effect.txt"), "utf8"), "1");
  assert.throws(() => process.kill(child.pid, 0), error => error.code === "ESRCH");
}
assert.equal(await readFile(resolve(output, "after-dispose-fs.txt"), "utf8"), "1");
for (const key of ["foreground", "duringDrain", "afterDispose"]) {
  assert.equal(report.results[key].exitCode, 0);
  assert.equal(report.results[key].timedOut, false);
}
assert.equal(await readFile(resolve(output, "result.json"), "utf8"), raw);
const result = { node: process.version, pid: process.pid, originalProbePid: report.pid,
  verifiedEventOrder: report.events, childPids: report.children.map(child => child.pid), allChildrenAbsent: true,
  processEffectCounts: ["1", "1", "1"], postDisposeFsEffect: "1",
  method: "Separate process validates actual retained files, production subprocess results and recorded control-flow order; no re-execution or original artifact mutation",
  limit: "Observed ordering is probe-side call/await evidence; not provider trace or nsjail kernel observation" };
await writeFile(target, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
