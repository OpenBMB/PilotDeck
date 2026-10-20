import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../../../../", import.meta.url).pathname;
const packageText = await readFile(join(root, "package.json"), "utf8");
const packageJson = JSON.parse(packageText);
const dependencyText = await readFile(join(root, "pnpm-lock.yaml"), "utf8");
const sourceRoots = ["src", "packages", "apps", "scripts"].map(name => join(root, name));
const sourceFiles = [];
for (const sourceRoot of sourceRoots) {
  for (const entry of await readdir(sourceRoot, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) continue;
    const file = join(entry.parentPath ?? sourceRoot, entry.name);
    if (file.includes("/node_modules/") || file.includes("/dist/")) continue;
    sourceFiles.push(file);
  }
}
const acpPattern = /\bACP\b|agent client protocol|acp[-_ ]json|json[-_ ]rpc/i;
const sourceHits = [];
for (const file of sourceFiles) {
  if (acpPattern.test(await readFile(file, "utf8"))) sourceHits.push(file.slice(root.length));
}
const semanticDependency = /agentclientprotocol|["']acp["']/i.test(`${packageText}\n${dependencyText}`);
const result = {
  packageBins: Object.keys(packageJson.bin ?? {}),
  sourceHits,
  runtimeAdapter: sourceHits.some(file => /acp/i.test(file)),
  stdioEntrypoint: Object.keys(packageJson.bin ?? {}).some(name => /acp/i.test(name)),
  dependency: semanticDependency,
  contract: "docs/architecture/acp-integration-contract.zh.md",
};
assert.deepEqual(result.packageBins, ["pilotdeck", "pilotdeck-agent-loop-sidecar"]);
assert.equal(result.runtimeAdapter, false);
assert.equal(result.stdioEntrypoint, false);
assert.equal(result.dependency, false);
console.log(JSON.stringify(result, null, 2));
