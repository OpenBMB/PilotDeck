import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createDesktopM1Source } from "./C-M1-desktop-source.js";
import { runAuthorizedM1 } from "./C-M1-live-runner.js";
import { redactProviderEvidence, runProviderDriver } from "./E-sdk-provider-driver.js";

assert.equal(process.argv[2], "--execute-user-authorized-batch", "explicit live execution flag required");
const evidence = await mkdtemp("/tmp/pilotdeck-M1-a6f2fbcd8/evidence/E-M1-live-");
process.env.E_ACCEPTANCE_EVIDENCE = evidence;
const source = createDesktopM1Source({ mode: "user-accepted-unknown-fee",
  userDecision: "你就用吧，大大方方的用", budgetIntentCny: 100 });
const startedAt = new Date().toISOString();
let reportedNativeCost = 0;
let reportedCostCount = 0;
try {
  const result = await runAuthorizedM1(source, async (configured, scenario) => {
    const artifact = await runProviderDriver(configured, scenario);
    for (const send of artifact.sends) {
      const amount = send.usage.nativeCost;
      if (typeof amount === "number" && Number.isFinite(amount)) { reportedNativeCost += amount; reportedCostCount++; }
    }
    return artifact;
  });
  const summary = { startedAt, endedAt: new Date().toISOString(), evidence, status: "completed",
    admission: result.admission, scenarios: result.artifacts.map(a => ({ scenario: a.scenario,
      root: a.root, sends: a.rawSends.length, status: a.result.status, reads: a.reads })),
    reportedNativeCost: { amount: reportedCostCount ? reportedNativeCost : null, reportedAttempts: reportedCostCount,
      currency: "unknown", actualBillVerified: false },
    billing: "Unknown route tariff accepted by user; usage is provider-reported where present; no actual bill verified." };
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
} catch (error) {
  const summary = redactProviderEvidence({ startedAt, endedAt: new Date().toISOString(), evidence, status: "failed-stopped",
    error: error instanceof Error ? { name: error.name, message: error.message } : { message: String(error) },
    billing: "All actual sends count; no retry or further scenario after failure; actual bill unknown." }, source);
  await writeFile(join(evidence, "summary.json"), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify(summary));
  process.exitCode = 1;
}
