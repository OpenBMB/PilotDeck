import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createDesktopM1Source } from "./C-M1-desktop-source.js";
import { createM1BatchAdmission } from "./C-M1-batch-admission.js";
import { runProviderDriver, redactProviderEvidence } from "./E-sdk-provider-driver.js";

assert.equal(process.argv[2], "--execute-authorized-cancellation", "explicit live flag required");
const evidence = await mkdtemp("/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-cancel-");
process.env.E_ACCEPTANCE_EVIDENCE = evidence;
const source = createDesktopM1Source({ mode: "user-accepted-unknown-fee",
  userDecision: "你就用吧，大大方方的用", budgetIntentCny: 100 });
const batch = createM1BatchAdmission(source.authorization!);
try {
  const artifact = await runProviderDriver({ ...source, mode: "live", maxRequests: 1,
    batchAdmission: batch, cancelAtFirstContent: true }, "cancel");
  const summary = { evidence, priorSends: 4, newSends: artifact.rawSends.length,
    cumulativeSends: 4 + artifact.rawSends.length, result: artifact.result.status,
    cancellation: artifact.cancellation, sends: artifact.sends,
    admission: batch.snapshot(), serverComputationTermination: "not observable; no claim",
    actualBill: "unknown; prior usage remains counted" };
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
} catch (error) {
  batch.stop();
  const summary = redactProviderEvidence({ evidence, priorSends: 4, admission: batch.snapshot(),
    status: "failed-stopped", error: error instanceof Error ? error.message : String(error) }, source);
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
  process.exitCode = 1;
}
