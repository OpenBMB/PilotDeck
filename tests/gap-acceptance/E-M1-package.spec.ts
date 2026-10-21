import assert from "node:assert/strict";
import test from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { cp, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const run = promisify(execFile);
test("M1 current SDK tarball installs outside repository and both public exports typecheck and execute", { timeout: 90000 }, async t => {
  const repo = process.env.E_M1_PACKAGE_SOURCE ?? resolve(import.meta.dirname, "../..");
  const root = await mkdtemp(join(tmpdir(), "E-M1-package-"));
  const packed = join(root, "sdk"); const consumer = join(root, "consumer");
  await mkdir(packed); await mkdir(consumer);
  for (const path of ["package.json", "README.md", "examples", "dist"]) await cp(join(repo, "packages/sdk", path), join(packed, path), { recursive: true });
  const env = { ...process.env }; delete env.NODE_OPTIONS;
  const commands: unknown[] = [];
  const execute = async (file: string, args: string[], cwd: string) => {
    try { const result = await run(file, args, { cwd, env, timeout: 60000, maxBuffer: 2000000 }); commands.push({ args, ...result }); return result.stdout; }
    catch (error) { await writeFile(join(root, "failure.json"), JSON.stringify({ commands, error: String(error),
      stdout: (error as { stdout?: string }).stdout, stderr: (error as { stderr?: string }).stderr }, null, 2)); throw error; }
  };
  t.diagnostic(`artifact=${join(root, "acceptance.json")}`);
  const pnpm = "/Users/a1/.cache/node/corepack/v1/pnpm/10.32.1/bin/pnpm.cjs";
  await execute(process.execPath, [pnpm, "pack", "--pack-destination", root], packed);
  const tarball = join(root, "pilotdeck-sdk-0.1.0-alpha.0.tgz");
  await writeFile(join(consumer, "package.json"), JSON.stringify({ name: "m1-external-consumer", private: true, type: "module" }));
  await execute(process.execPath, [pnpm, "add", "--ignore-scripts", "--lockfile=false", tarball], consumer);
  const currentEntityExports = process.env.E_M1_PACKAGE_SOURCE ? "" : `import type { PilotDeckEntityQuery } from "@pilotdeck/sdk";
const query: PilotDeckEntityQuery = { projectId: "p", sessionId: "s" }; void query;
if (typeof sdk.experimentalEntities !== "function") throw new Error("missing current entity export");`;
  await writeFile(join(consumer, "consumer.ts"), `import * as sdk from "@pilotdeck/sdk";
import * as embedded from "@pilotdeck/sdk/embedded";
import type { PilotDeckOptions } from "@pilotdeck/sdk";
const options: PilotDeckOptions = { projectKey: "p" };
void options;
${currentEntityExports}
if (typeof sdk.createPilotDeckClient !== "function"
  || typeof embedded.createEmbeddedPilotDeckClient !== "function") throw new Error("missing public export");
console.log(JSON.stringify({ root: "@pilotdeck/sdk", embedded: "@pilotdeck/sdk/embedded", installed: true }));
`);
  await execute(process.execPath, [join(repo, "node_modules/typescript/bin/tsc"), "--strict", "--skipLibCheck", "--target", "ES2022",
    "--module", "NodeNext", "--moduleResolution", "NodeNext", "--outDir", join(consumer, "compiled"), join(consumer, "consumer.ts")], consumer);
  const result = JSON.parse(await execute(process.execPath, [join(consumer, "compiled/consumer.js")], consumer));
  assert.equal(result.installed, true);
  const manifest = JSON.parse(await readFile(join(consumer, "node_modules/@pilotdeck/sdk/package.json"), "utf8"));
  assert.deepEqual(Object.keys(manifest.exports), [".", "./embedded"]);
  await writeFile(join(root, "acceptance.json"), JSON.stringify({ root, source: process.env.E_M1_PACKAGE_SOURCE ?? "a6f2fbcd8 SDK unchanged since S1", tarball, commands, result,
    boundary: "real packed tarball and isolated registry dependency installation; public type/import only, no live model or repeated SDK ten scenarios" }, null, 2));
});
