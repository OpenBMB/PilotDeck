import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, writeFile, symlink } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/remote-cancellation-source");
assert(!existsSync(output), "Preserve prior extraction; do not overwrite it.");
await mkdir(output);
const remotePath = "/tmp/pilotdeck-d-current-20261018-full-artifacts/source-snapshot.tgz";
const fetched = spawnSync("ssh", ["jinan40", "cat " + remotePath], {maxBuffer: 32 * 1024 * 1024});
assert.equal(fetched.status, 0, fetched.stderr.toString());
const archive = resolve(output, "source-snapshot.tgz");
await writeFile(archive, fetched.stdout);
const listed = spawnSync("tar", ["-tzf", archive], {encoding: "utf8", maxBuffer: 4 * 1024 * 1024});
assert.equal(listed.status, 0, listed.stderr);
const entries = listed.stdout.trim().split("\n");
assert(entries.every(path => !path.startsWith("/") && !path.split("/").includes("..") && !path.split("/").includes(".git")));
const sourceRoot = resolve(output, "source");
await mkdir(sourceRoot);
const extracted = spawnSync("tar", ["-xzf", archive, "-C", sourceRoot], {encoding: "utf8"});
assert.equal(extracted.status, 0, extracted.stderr);
await symlink(resolve(root, "node_modules"), resolve(sourceRoot, "node_modules"), "dir");
await writeFile(resolve(output, "provenance.json"), JSON.stringify({
  node: process.version, platform: process.platform, sourceRoot, remotePath, entryCount: entries.length,
  method: "Read-only SSH binary archive fetch and original extraction under D; dependencies linked from existing local installation; no builds, install scripts or source edits",
}, null, 2) + "\n");
console.log(sourceRoot);
