const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve("docs/architecture/runtime-review-20261016/D/artifacts");
const output = path.join(root, "phase1-execution-fork-hook-20261020");
const previous = JSON.parse(fs.readFileSync(path.join(root, "D-catch-final-20261020/inventory.json")));
const inventory = JSON.parse(fs.readFileSync(path.join(output, "catch/inventory.json")));
const explanations = {
  "src/sandbox/SessionExecutionForks.ts:then.reject:create": "warn sandbox.fork.create; release failed creation reservation then rethrow original error",
  "src/sandbox/SessionExecutionForks.ts:then.reject:settle": "warn sandbox.fork.settle; rethrow original failure, retain reservation and first settlement promise",
  "src/sandbox/SessionExecutionForks.ts:allSettled": "collect every rollback/first settlement result; AggregateError retains failures; Host/provider disposal consumers log the aggregate",
  "src/sandbox/SessionExecutionProviderHost.ts:allSettled": "fork disposal result is merged with original handle/provider results and logged before AggregateError",
  "src/sandbox/nsjail/NsjailProvider.ts:allSettled:release": "both handle disposers attempted even if one throws; every failure warned at forkRelease, aggregate returned",
  "src/sandbox/nsjail/NsjailProvider.ts:catch:outer": "original fork failure warned; cleanup awaited, target removed only after drain; cleanup failure warned and aggregated with original",
  "src/sandbox/nsjail/NsjailProvider.ts:catch:inner": "warn forkCleanup and throw AggregateError preserving original and cleanup errors",
  "src/sandbox/nsjail/NsjailProvider.ts:allSettled:dispose": "fork results merged with original handle results; each failure logged by disposeSessions before aggregate",
};
const delta = inventory.handlers.filter(row => !previous.handlers.some(old => old.file === row.file && old.kind === row.kind && old.body === row.body));
assert.equal(delta.length, 8);
const reviewed = delta.map(row => {
  let key = `${row.file}:${row.kind}`;
  if (row.file.endsWith("SessionExecutionForks.ts") && row.kind === "then.reject") key += row.body.includes("sandbox.fork.create") ? ":create" : ":settle";
  if (row.file.endsWith("NsjailProvider.ts")) key += row.kind === "allSettled"
    ? row.body.includes("forkResults") ? ":dispose" : ":release"
    : row.body.includes("sandbox.nsjail.NsjailProvider.forkSession") ? ":outer" : ":inner";
  assert.ok(explanations[key], key);
  return { ...row, review: explanations[key], dynamicScope: "Five local fork contract cases and one real Linux/nsjail case; not every failure branch injected" };
});
const files = [...new Set([...inventory.files.map(row => row.file), ...inventory.nonJs])].sort();
const manifest = { parsedFiles: inventory.files.length, nonJs: inventory.nonJs.length, productionPaths: files.length,
  automaticPositions: inventory.handlers.length, retainedManualPositions: 43, totalPositions: inventory.handlers.length + 43,
  dPositions: inventory.handlers.length + 42, bInventoryOnly: 1, deltaPositions: reviewed.length,
  previousAutomaticBodiesMatched: inventory.handlers.length - reviewed.length,
  addedSource: "src/sandbox/SessionExecutionForks.ts", removedSource: [], exclusions: inventory.exclusions,
  nonJsPaths: inventory.nonJs, embedded: inventory.embedded,
  files: files.map(file => ({ file, owner: file.endsWith("ConcurrentToolScheduler.ts") ? "B inventory-only" : "D",
    automatic: inventory.handlers.filter(row => row.file === file).length })), reviewed };
fs.writeFileSync(path.join(output, "catch/increment-review.json"), JSON.stringify(manifest, null, 2));
for (const file of ["src/tool/protocol/types.ts", "src/tool/execution/ToolRuntime.ts", "src/sandbox/SessionExecutionForks.ts",
  "src/sandbox/SessionExecutionProviderHost.ts", "src/sandbox/nsjail/NsjailProvider.ts",
  "tests/tool/D-phase1-natural-hook-identity.spec.ts", "tests/tool/D-phase1-execution-fork.spec.ts", "tests/tool/D-phase1-linux-execution-fork.spec.ts"]) {
  const target = path.join(output, "inputs", file);
  fs.mkdirSync(path.dirname(target), { recursive: true }); fs.copyFileSync(file, target);
}
console.log(JSON.stringify({ parsedFiles: manifest.parsedFiles, productionPaths: files.length,
  automaticPositions: manifest.automaticPositions, totalPositions: manifest.totalPositions, dPositions: manifest.dPositions,
  deltaReviewed: reviewed.length, previousBodiesMatched: manifest.previousAutomaticBodiesMatched }));
