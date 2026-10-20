import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, realpathSync, rmSync, symlinkSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const artifact = realpathSync(process.env.E_MEMORY_PACKAGE_DIR);
const isolated = mkdtempSync(join(tmpdir(), "pilotdeck-E-memory-exports-"));
mkdirSync(join(isolated, "node_modules"));
symlinkSync(artifact, join(isolated, "node_modules", "edgeclaw-memory-core"), "dir");
process.once("exit", () => rmSync(isolated, { recursive: true, force: true }));
const parentURL = pathToFileURL(join(isolated, "probe.mjs")).href;

// Change only the package search location; Node still interprets the original exports.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier !== "edgeclaw-memory-core") return nextResolve(specifier, context);
    const result = nextResolve(specifier, { ...context, parentURL });
    assert.equal(realpathSync(fileURLToPath(result.url)), join(artifact, "lib", "index.js"));
    return result;
  },
});
process.stderr.write(`[E-memory-package] ${import.meta.resolve("edgeclaw-memory-core")}\n`);
