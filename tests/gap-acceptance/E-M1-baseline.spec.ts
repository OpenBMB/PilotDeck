import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

test("M1 commit contains exact final S1 source overlays and unchanged dependency inputs", async () => {
  const repo = resolve(import.meta.dirname, "../..");
  const original = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
  const s1 = "/tmp/pilotdeck-gap-acceptance-20261021-E/source";
  const git = (...args: string[]) => execFileSync("git", ["-C", original, ...args]);
  const files = git("diff", "--name-only", "2412469877d8862fc5ae963590dc50cdb81ba257", "a6f2fbcd8", "--", "src", "packages", "tests")
    .toString().trim().split("\n");
  const comparisons = [];
  for (const file of files) {
    const committed = git("show", `a6f2fbcd8:${file}`);
    assert.ok(committed.equals(await readFile(join(s1, file))), `S1 overlay differs: ${file}`);
    const currentEquals = committed.equals(await readFile(join(repo, file)));
    if (file !== "tests/gap-acceptance/E-sdk-provider-driver.ts") assert.ok(currentEquals, `M1 source differs: ${file}`);
    comparisons.push({ file, s1EqualsCommitted: true, m1EqualsCommitted: currentEquals,
      ...(currentEquals ? {} : { overlay: "explicit M1 provider protocol/batch admission test-driver edit" }) });
  }
  for (const file of ["package.json", "pnpm-lock.yaml", "packages/sdk/package.json"]) {
    assert.ok(git("show", `2412469877d8862fc5ae963590dc50cdb81ba257:${file}`).equals(git("show", `a6f2fbcd8:${file}`)), `dependency input changed: ${file}`);
  }
  const production = files.filter(file => file.startsWith("src/"));
  assert.deepEqual(production, ["src/adapters/acp/AcpGatewayAdapter.ts", "src/agent/session/AgentSession.ts",
    "src/agent/turn/TurnRunner.ts", "src/cli/ProjectSessionFactory.ts"]);
  await writeFile(join(process.env.E_ACCEPTANCE_EVIDENCE!, "E-M1-source-comparison.json"), JSON.stringify({
    commit: "a6f2fbcd8", originalS1: "2412469877d8862fc5ae963590dc50cdb81ba257", comparisons, production,
    dependencyInputsUnchanged: true, boundary: "byte equality only; old test passes retain their original execution provenance" }, null, 2));
});
