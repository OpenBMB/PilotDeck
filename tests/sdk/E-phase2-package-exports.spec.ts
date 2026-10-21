import assert from "node:assert/strict";
import test from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const execute = promisify(execFile);

test("final SDK source builds in isolation and consumers use original package exports", { timeout: 90_000 }, async t => {
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  const root = await mkdtemp(join(tmpdir(), "E-package-exports-"));
  const packed = join(root, "packed-sdk");
  const consumer = join(root, "consumer");
  await mkdir(packed);
  await mkdir(join(consumer, "node_modules", "@pilotdeck"), { recursive: true });
  const manifestText = await readFile(join(repo, "packages/sdk/package.json"), "utf8");
  const manifest = JSON.parse(manifestText);
  await writeFile(join(packed, "package.json"), manifestText);
  await writeFile(join(consumer, "package.json"), JSON.stringify({ type: "module" }));
  await symlink(join(repo, "node_modules"), join(packed, "node_modules"), "dir");
  await symlink(packed, join(consumer, "node_modules", "@pilotdeck", "sdk"), "dir");
  await symlink(join(repo, "node_modules", "@types"), join(consumer, "node_modules", "@types"), "dir");
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  const compiler = join(repo, "node_modules/typescript/bin/tsc");
  const commands: { args: string[]; stdout: string; stderr: string }[] = [];
  const run = async (args: string[], cwd: string) => {
    try {
      const result = await execute(process.execPath, args, { cwd, env, timeout: 60_000, maxBuffer: 2_000_000 });
      commands.push({ args, stdout: result.stdout, stderr: result.stderr });
      return result.stdout;
    } catch (error) {
      await writeFile(join(root, "failed-command.json"), JSON.stringify({ commands, error: String(error),
        stdout: (error as { stdout?: string }).stdout, stderr: (error as { stderr?: string }).stderr }, null, 2));
      throw error;
    }
  };
  t.diagnostic(`artifact=${join(root, "acceptance.json")}`);
  await run([compiler, "-p", join(repo, "packages/sdk/tsconfig.json"), "--outDir", join(packed, "dist")], repo);
  const source = `import assert from "node:assert/strict";
import * as sdk from "@pilotdeck/sdk";
import * as embedded from "@pilotdeck/sdk/embedded";
import type { PilotDeckQuery, PilotDeckOptions, PilotDeckEntityQuery } from "@pilotdeck/sdk";
import type { PilotDeckEmbeddedConnectionOptions } from "@pilotdeck/sdk/embedded";
const options: PilotDeckOptions = { projectKey: "p" };
const query: PilotDeckEntityQuery = { projectId: "p", sessionId: "s" };
const acceptsQuery = (_query: PilotDeckQuery) => undefined;
const acceptsEmbedded = (_connection: PilotDeckEmbeddedConnectionOptions) => undefined;
void options; void acceptsQuery; void acceptsEmbedded;
for (const name of ["query", "createPilotDeckClient", "experimentalEntities", "experimentalExecutionEntities", "createSdkMcpServer"] as const) assert.equal(typeof sdk[name], "function");
for (const name of ["createEmbeddedQuery", "createEmbeddedPilotDeckClient", "PilotDeckEmbeddedTransport"] as const) assert.equal(typeof embedded[name], "function");
let requests = 0;
const transport = { async connect() { return { mode: "remote" as const, capabilities: ["entities_query"] }; }, async request() { requests++; throw new Error("unexpected request"); } };
for (const promise of [sdk.experimentalEntities(transport).query(query), sdk.experimentalExecutionEntities(transport).query("s")]) await assert.rejects(promise, { code: "CAPABILITY_UNAVAILABLE" });
assert.equal(requests, 0);
console.log(JSON.stringify({ exports: ["@pilotdeck/sdk", "@pilotdeck/sdk/embedded"], requests, publicFunctions: 8 }));
`;
  await writeFile(join(consumer, "consumer.ts"), source);
  await run([compiler, "--strict", "--skipLibCheck", "--target", "ES2022", "--module", "NodeNext",
    "--moduleResolution", "NodeNext", "--types", "node", "--outDir", join(consumer, "compiled"), join(consumer, "consumer.ts")], consumer);
  const output = await run([join(consumer, "compiled", "consumer.js")], consumer);
  const result = JSON.parse(output);
  assert.deepEqual(Object.keys(manifest.exports), [".", "./embedded"]);
  assert.equal(result.requests, 0);
  await writeFile(join(root, "acceptance.json"), JSON.stringify({ root, exports: manifest.exports,
    dependencies: "existing repository node_modules symlinks only", commands, result }, null, 2));
});
