const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const base = path.join(__dirname, "artifacts");
const previous = path.join(base, "D-catch-final-20261020");
const output = path.join(base, "phase1-D-closure-20261020");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const old = read(path.join(previous, "inventory.json"));
const current = read(path.join(output, "inventory.json"));
const review = read(path.join(previous, "review.json")).rows;
const oldHandlers = new Map(old.handlers.map((row) => [row.id, row]));
const currentIds = new Set(current.handlers.map((row) => row.id));
const reviewIds = new Set(review.map((row) => row.id));
const sorted = (values) => [...values].sort();
assert.deepEqual(sorted(current.files.map((row) => row.file)), sorted(old.files.map((row) => row.file)));
assert.deepEqual(sorted(current.nonJs), sorted(old.nonJs));
assert.deepEqual(sorted(currentIds), sorted(oldHandlers.keys()));
for (const row of current.handlers) {
  assert.equal(row.body, oldHandlers.get(row.id).body, row.id);
  assert.ok(reviewIds.has(row.id), `Missing previous review: ${row.id}`);
}
const manual = review.filter((row) => !currentIds.has(row.id));
const manualSites = manual.map((row) => {
  const lines = fs.readFileSync(row.file, "utf8").split("\n");
  assert.ok(row.line > 0 && row.line <= lines.length, row.id);
  return { ...row, currentContextStart: Math.max(1, row.line - 2),
    currentContext: lines.slice(Math.max(0, row.line - 3), row.line + 5).join("\n"),
    currentCheck: "2026-10-20 source branch reread; static only, no historical whole-file byte comparison" };
});

const noManual = {
  "apps/desktop/scripts/install-rpm-build-deps.sh": "set -euo pipefail; direct dnf/gem commands, no catch/failure suppression handler",
  "apps/desktop/scripts/rebuild-icon.ps1": "direct System.Drawing and file operations; no try/catch/trap or error-action suppression handler",
  "apps/desktop/resources/installer-start-app.nsh": "StartApp macro delegates to PilotDeckStartApp; no local error branch",
  "apps/desktop/resources/installer.nsh": "installer UI/cancel/launcher macros; no local catch/failure suppression branch; payload branches inventoried separately",
  "apps/desktop/resources/rpm-posttrans.sh": "command availability selects alternatives or symlink; no catch/suppressed failure branch",
};
const production = sorted(new Set([...current.files.map((row) => row.file), ...current.nonJs])).map((file) => {
  const handlers = current.handlers.filter((row) => row.file === file);
  const extra = manualSites.filter((row) => row.file === file);
  const owner = file === "src/tool/scheduler/ConcurrentToolScheduler.ts" ? "B" : "D";
  const isNonJs = current.nonJs.includes(file);
  if (isNonJs && extra.length === 0) assert.ok(noManual[file], `Unexplained non-JS file: ${file}`);
  return { file, owner, language: path.extname(file).slice(1), automaticHandlers: handlers.length,
    manualSites: extra.length, reviewRows: handlers.length + extra.length,
    handlerIds: handlers.map((row) => row.id), manualIds: extra.map((row) => row.id),
    latestCoverage: owner === "B" ? "inventory-only; B retains certification" :
      isNonJs ? "manual source branch reread; embedded JS separately parsed where present" :
        "current automatic handler ids/bodies equal prior reviewed inventory; manual branches reread where present",
    zeroHandlerReason: noManual[file] ?? (handlers.length + extra.length === 0 ? "No enumerated catch/rejection/error-event/allSettled/except handler; not a dynamic execution claim" : null) };
});

// Reconcile every path, including non-code files that the parser inventory omits.
const excludedPaths = new Set(current.exclusions.filter((row) => !row.line).map((row) => row.path));
const skippedDirectories = new Set(["node_modules", "dist", "dist-electron", ".runtime", ".git", "vendor", "__pycache__"]);
const included = new Set(production.map((row) => row.file));
const nonCode = [];
function walk(directory) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`;
    if (excludedPaths.has(file)) continue;
    if (entry.isDirectory()) {
      assert.ok(!skippedDirectories.has(entry.name), `Unregistered generated directory: ${file}`);
      walk(file);
    } else if (!included.has(file)) {
      assert.ok(!/\.(?:ts|tsx|js|mjs|cjs|py|sh|ps1|cs|nsh|html)$/.test(file), `Unaccounted source: ${file}`);
      nonCode.push({ path: file, reason: "non-executable documentation/configuration/asset; outside handler parsing", extension: path.extname(file) || "(none)" });
    }
  }
}
for (const root of [...current.roots, "apps/desktop/runtime"]) walk(root);
const summary = {
  generatedAt: new Date().toISOString(), branch: "standalone_alpha1_clean_1009",
  head: "44440c9fd23eacc73d0826e662f746bd28da5aa1", source: "current dirty worktree; no new build or dynamic test",
  parsedFiles: current.files.length, additionalNonJsFiles: current.nonJs.length, productionFiles: production.length,
  automaticHandlers: current.handlers.length, manualSites: manualSites.length, priorReviewRows: review.length,
  dReviewRows: production.filter((row) => row.owner === "D").reduce((sum, row) => sum + row.reviewRows, 0),
  bInventoryRows: production.filter((row) => row.owner === "B").reduce((sum, row) => sum + row.reviewRows, 0),
  parsedFilesWithZeroAutomaticHandlers: current.files.filter((row) => row.handlerCount === 0).length,
  embeddedPrograms: current.embedded.length, explicitExclusionEntries: current.exclusions.length,
  nonCodeFiles: nonCode.length, latestHandlerIdsAndBodiesMatch: true,
  wholeFileEqualityEstablished: false, dynamicFaultInjectionAtEverySite: false,
};
const manifest = { summary, roots: current.roots, additionalStandaloneSource: "scripts/session-sandbox-rootfs.mjs",
  runtimeInventory: "apps/desktop/runtime inspected for non-code package manifests; no extra executable source found",
  production, embedded: current.embedded, exclusions: current.exclusions,
  nonCode: nonCode.sort((a, b) => a.path.localeCompare(b.path)), ownerExceptions: current.ownerExceptions, manualSites };
fs.writeFileSync(path.join(output, "file-coverage.json"), JSON.stringify(manifest, null, 2) + "\n");
const lines = ["# D current production catch file reconciliation", "",
  "Current dirty worktree, 2026-10-20. Static reconciliation only. Previous review and failures remain unchanged.", "",
  `Parsed files ${summary.parsedFiles}; additional non-JS ${summary.additionalNonJsFiles}; total production paths ${summary.productionFiles}.`,
  `Automatic positions ${summary.automaticHandlers}; additional manual positions ${summary.manualSites}; prior review rows ${summary.priorReviewRows}. D rows ${summary.dReviewRows}; B inventory-only rows ${summary.bInventoryRows}.`,
  "All current automatic handler IDs/bodies and parsed/non-JS path sets match the prior review. Whole-file byte equality and per-site dynamic injection are not claimed.",
  "Manual site contexts and precise coverage limits are in file-coverage.json. Non-JS zero-handler reasons were checked against full source.", "",
  "## Complete production file list", "", "| File | Owner | Automatic | Manual | Current coverage |", "| --- | --- | ---: | ---: | --- |",
  ...production.map((row) => `| ${row.file} | ${row.owner} | ${row.automaticHandlers} | ${row.manualSites} | ${row.zeroHandlerReason ?? row.latestCoverage} |`),
  "", "## Embedded programs", "", ...current.embedded.map((row) => `- ${row.file}:${row.line} ${row.variable}`),
  "", "## Explicit test/generated/function exclusions", "", ...current.exclusions.map((row) => `- ${row.path}${row.line ? `:${row.line}` : ""}: ${row.reason}`),
  "", "## Non-code paths excluded from handler parsing", "", ...manifest.nonCode.map((row) => `- ${row.path}: ${row.reason}`),
  "", "## Ownership exceptions", "", ...current.ownerExceptions.map((row) => `- ${row.path}: owner ${row.owner}; ${row.reason}`), "",
  "src/runtime is outside these roots and remains E-owned. ConcurrentToolScheduler.ts is included for path/handler reconciliation only. No claim of whole-project catch acceptance follows from this D manifest.", ""];
fs.writeFileSync(path.join(output, "files.md"), lines.join("\n"));
console.log(JSON.stringify(summary));
