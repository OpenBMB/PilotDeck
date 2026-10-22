import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

async function worker(mode: string, root: string): Promise<any> {
  const child = spawn(process.execPath, ["--import", "tsx", new URL("./A-replacement-worker.ts", import.meta.url).pathname, mode, root],
    { stdio: ["ignore", "pipe", "pipe"], env: process.env });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", data => { stdout += String(data); });
  child.stderr.on("data", data => { stderr += String(data); });
  const exit = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  const timeout = setTimeout(() => child.kill("SIGKILL"), 15000);
  try {
    assert.equal(await exit, 0, `${mode}\n${stderr}\n${stdout}`);
    const result = stdout.split("\n").find(line => line.startsWith("A_RESULT "));
    assert.ok(result);
    return JSON.parse(result.slice("A_RESULT ".length));
  } finally { clearTimeout(timeout); }
}

test("A-R2-22 original recovery outcomes retain two sessions and projects through the shared authorized query", { timeout: 60000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-recovery-identities-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prepared = await worker("prepare", root);
  const recovered = await worker("recover", root);
  assert.notEqual(prepared.pid, recovered.pid);
  assert.equal(recovered.result.committed, 1);
  assert.equal(recovered.result.rolledBack, 1);
  assert.deepEqual(recovered.result.failures, []);
  assert.equal(recovered.result.outcomes?.length, 2, "original recovery must identify each reliable original transaction");
  for (let i = 0; i < prepared.saved.length; i++) {
    const plan = prepared.saved[i];
    const outcome = recovered.result.outcomes.find((item: any) => item.transactionId === plan.transactionId);
    assert.deepEqual(outcome, { projectRoot: plan.projectRoot, sessionId: plan.sessionId,
      transactionId: plan.transactionId, action: plan.action, status: "confirmed" });
    const page = recovered.pages[i];
    assert.equal(page.durability, "memory");
    assert.notEqual(page.completeness, "complete");
    assert.equal(page.records.length, 1, "original scope must have exactly its own transaction");
    assert.equal(page.records[0].data.entityChange.entity.id, plan.transactionId);
    assert.equal(page.records[0].data.entityChange.action, plan.action);
    assert.equal(page.records[0].data.entityChange.phase, "confirmed");
    if (plan.action === "rollback") assert.equal(await readFile(plan.path, "utf8"), plan.original);
  }
  assert.equal(recovered.count, 2);
  assert.equal(recovered.afterCount, 2, "repeated recovery cannot produce a second effect or record");
  const cold = await worker("cold-query", root);
  assert.equal(new Set([prepared.pid, recovered.pid, cold.pid]).size, 3);
  for (const page of cold.pages) {
    assert.equal(page.records.length, 0);
    assert.ok(["incomplete", "unavailable"].includes(page.completeness));
    assert.ok(page.reasons.includes("entity_history_unavailable"));
  }
});

for (const profile of ["legacy", "broken"]) test(`A-R2-23 ${profile} journals expose an identity gap without fabricating scoped entities`, { timeout: 60000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), `A-recovery-${profile}-`));
  t.after(() => rm(root, { recursive: true, force: true }));
  await worker("prepare-" + profile, root);
  const recovered = await worker("recover", root);
  assert.equal(recovered.count, 0);
  assert.equal(recovered.result.outcomes?.length ?? 0, 0);
  assert.ok(recovered.result.reasons?.length, "unknown original identity must remain an explicit gap");
  assert.equal(recovered.summaries[0].completeness, "incomplete");
  if (profile === "broken") assert.equal(recovered.result.failures.length, 2);
});

test("A-R2-24 reliable identity with failed original rollback remains result_unknown", { timeout: 60000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "A-recovery-unknown-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prepared = await worker("prepare-failure", root);
  const recovered = await worker("recover", root);
  const plan = prepared.saved[1];
  assert.equal(recovered.result.failures.length, 1);
  const outcome = recovered.result.outcomes?.find((item: any) => item.transactionId === plan.transactionId);
  assert.equal(outcome?.status, "result_unknown");
  assert.equal(outcome?.action, "rollback");
  assert.equal(recovered.pages[1].records[0]?.data.entityChange.phase, "result_unknown");
});
