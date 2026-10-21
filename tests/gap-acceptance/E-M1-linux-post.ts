import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { nsjailCgroupSessionKey } from "../../src/sandbox/nsjail/NsjailCgroupLease.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

const evidence = process.argv[2];
assert.ok(evidence, "explicit prior failure evidence directory required; this entry never sends");
const failure = JSON.parse(await readFile(join(evidence, "E-sdk-provider-tool-failure.json"), "utf8"));
const binding = failure.execution.bindings[0];
const history = await readAgentProjectSessionPersistence({ projectRoot: failure.root,
  pilotHome: join(failure.root, "home"), sessionId: binding.sessionKey });
const group = join("/sys/fs/cgroup/user.slice/user-52005.slice/user@52005.service/app.slice/pilotdeck-d-m1-20261021.service",
  `session-${await nsjailCgroupSessionKey(dirname(binding.storage.workspace), binding.sandboxKey)}-${binding.generation}`);
await assert.rejects(stat(group), { code: "ENOENT" });
for (const file of [join(failure.root, "pilotdeck.yaml"), join(failure.root, "home", "pilotdeck.yaml"), process.argv[3]]) {
  assert.ok(file); await assert.rejects(stat(file), { code: "ENOENT" });
}
assert.equal(await readFile(join(binding.storage.workspace, "input.txt"), "utf8"), "fixed natural tool input\n");
await writeFile(join(evidence, "native-history-post.json"), JSON.stringify(history, null, 2));
await writeFile(join(evidence, "post-run.json"), JSON.stringify({ groupReleased: true, group, configsDeleted: true,
  fileBytesVerified: true, reads: failure.reads, actualSends: failure.rawSends.length,
  boundary: "read-only post-run collection after original failed live; no new request or fabricated success" }, null, 2));
