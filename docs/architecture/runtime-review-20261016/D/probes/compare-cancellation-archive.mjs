import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const output = resolve(root, "docs/architecture/runtime-review-20261016/D/artifacts/gateway-permission-abort-recovery");
const paths = ["src/agent/modules/transport/agentLoopSidecarServer.ts", "src/agent/loop/TurnFinalizer.ts", "src/agent/runtime/context/loopContext.ts", "src/agent/loop/tools/applyToolResultMessages.ts", "tests/cli/session-sandbox-cancellation.spec.ts"];
const remoteCode = `import json,tarfile; t=tarfile.open("/tmp/pilotdeck-d-current-20261018-full-artifacts/source-snapshot.tgz"); paths=${JSON.stringify(paths)}; print(json.dumps({p:t.extractfile("./"+p).read().decode() for p in paths}))`;
const quoted = "'" + remoteCode.replaceAll("'", "'\\''") + "'";
const remote = spawnSync("ssh", ["jinan40", "/usr/bin/python3 -c " + quoted], {encoding: "utf8", maxBuffer: 4 * 1024 * 1024});
assert.equal(remote.status, 0, remote.stderr);
const archived = JSON.parse(remote.stdout);
const rows = [];
for (const path of paths) {
  const current = await readFile(resolve(root, path), "utf8");
  const head = spawnSync("git", ["show", "HEAD:" + path], {cwd: root, encoding: "utf8", maxBuffer: 1024 * 1024});
  assert.equal(head.status, 0, head.stderr);
  const archivedLines = archived[path].split("\n");
  const currentLines = current.split("\n");
  let firstDifference = 0;
  while (firstDifference < Math.max(archivedLines.length, currentLines.length) && archivedLines[firstDifference] === currentLines[firstDifference]) firstDifference++;
  rows.push({path, archiveEqualsHead: archived[path] === head.stdout, currentEqualsArchive: current === archived[path],
    archivedLines: archivedLines.length, currentLines: currentLines.length,
    firstDifference: current === archived[path] ? null : {line: firstDifference + 1, archived: archivedLines[firstDifference], current: currentLines[firstDifference]},
    relevantArchivedExcerpt: path.endsWith("agentLoopSidecarServer.ts") ? archivedLines.slice(485, 516).map((text, index) => ({line: 486 + index, text}))
      : path.endsWith("TurnFinalizer.ts") ? archivedLines.slice(64, 75).map((text, index) => ({line: 65 + index, text})) : undefined});
}
const result = {node: process.version, method: "Read-only SSH tarfile source reads, exact text comparison to local git HEAD and current worktree; no checksums, remote writes or rerun", remoteArchive: "/tmp/pilotdeck-d-current-20261018-full-artifacts/source-snapshot.tgz", rows};
await writeFile(resolve(output, "remote-archive-source-comparison.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(rows.map(({relevantArchivedExcerpt, ...row}) => row), null, 2));
