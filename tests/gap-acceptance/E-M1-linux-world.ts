import assert from "node:assert/strict";
import { readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { NsjailSessionExecutionProvider } from "../../src/sandbox/nsjail/NsjailProvider.js";
import { nsjailCgroupSessionKey } from "../../src/sandbox/nsjail/NsjailCgroupLease.js";
import { runProviderDriver } from "./E-sdk-provider-driver.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import { rm } from "node:fs/promises";
import type { ProviderSource } from "./E-sdk-provider-driver.js";

const live = process.argv[2] === "--execute-authorized-linux-live";
assert.ok(live || process.argv[2] === "--execute-zero-live-linux-fixture", "explicit fixture or authorized live execution required");
assert.equal(process.platform, "linux");
const cgroupV2Root = process.env.PILOTDECK_NSJAIL_CGROUP_ROOT;
assert.ok(cgroupV2Root, "delegated helper cgroup root required");
assert.ok(process.env.PILOTDECK_NSJAIL_BIN);
assert.ok(process.env.PILOTDECK_NSJAIL_ROOTFS);
let sends = 0;
const configPath = live ? process.argv[3] : undefined;
let source: Omit<ProviderSource, "fetch" | "executionProviderFactory"> | undefined;
try {
if (live) {
  assert.ok(configPath, "private temporary config required");
  const metadata = await stat(configPath);
  assert.equal(metadata.mode & 0o777, 0o600);
  source = JSON.parse(await readFile(configPath, "utf8"));
  assert.equal(source!.mode, "live"); assert.equal(source!.maxRequests, 2);
  assert.equal(source!.timeoutMs, 45000); assert.equal(source!.maxOutputTokensPerRequest, 256);
  assert.equal(source!.authorization?.maxRequests, 2);
  await rm(configPath);
}
const artifact = await runProviderDriver({ ...(source ?? { mode: "fixture", protocol: "openai", provider: "fixture", model: "fixed",
  apiKey: "in-memory-fixture", url: "https://fixture.invalid", maxRequests: 2, maxOutputTokensPerRequest: 256,
  }),
  ...(live ? { batchAdmission: createM1BatchAdmission(source!.authorization!),
    inputTokenUpperBound: async (body: unknown) => {
      const bytes = Buffer.byteLength(JSON.stringify(body)); assert.ok(bytes <= 65536); return bytes;
    } } : {}),
  executionProviderFactory: sessionsRoot => new NsjailSessionExecutionProvider({ sessionsRoot, cgroupV2Root,
    executable: process.env.PILOTDECK_NSJAIL_BIN, rootfs: process.env.PILOTDECK_NSJAIL_ROOTFS! }),
  fetch: live ? async (url, init) => { sends++; return fetch(url, init); } : async () => {
    sends++;
    const tool = sends === 1;
    const delta = tool ? { role: "assistant", tool_calls: [{ index: 0, id: "read-once", type: "function",
      function: { name: "read_file", arguments: '{"file_path":"input.txt"}' } }] }
      : { role: "assistant", content: "fixed natural tool input" };
    return new Response(`data: ${JSON.stringify({ id: `fixture-${sends}`, choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`
      + `data: ${JSON.stringify({ id: `fixture-${sends}`, choices: [{ index: 0, delta: {}, finish_reason: tool ? "tool_calls" : "stop" }],
        usage: { prompt_tokens: 7, completion_tokens: 2, total_tokens: 9 } })}\n\ndata: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } });
  } }, "tool");
assert.equal(sends, 2);
assert.equal(artifact.execution.providerId, "nsjail");
assert.equal(artifact.execution.bindings.length, 1);
assert.ok(artifact.execution.handleDisposeCalls > 0);
assert.ok(artifact.execution.providerDisposeCalls > 0);
const binding = artifact.execution.bindings[0];
assert.equal(await readFile(join(binding.storage.workspace, "input.txt"), "utf8"), "fixed natural tool input\n");
const group = join(cgroupV2Root, `session-${await nsjailCgroupSessionKey(dirname(binding.storage.workspace), binding.sandboxKey)}-${binding.generation}`);
await assert.rejects(stat(group), { code: "ENOENT" });
assert.ok(JSON.stringify(artifact.events).includes("fixed natural tool input"));
await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-linux-world.json"), JSON.stringify({
  status: live ? "passed-authorized-live" : "passed-zero-live-fixture", sends, artifactRoot: artifact.root, execution: artifact.execution, reads: artifact.reads,
  attempts: artifact.sends, deadline: artifact.deadline,
  cgroupV2Root, group, groupReleased: true, sourceCommit: "a6f2fbcd8f807c6678b41c55d7ba8c45e1298db9",
  boundary: live ? "current original SDK/Gateway/stdio and actual provider model with real Nsjail world; no claim about other protocols or plugin compatibility"
    : "current original Gateway/stdio and real Nsjail world, synthetic in-memory model SSE only; not live model/jail acceptance",
}, null, 2));
} finally { if (configPath) await rm(configPath, { force: true }); }
