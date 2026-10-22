import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import test from "node:test";
import ts from "typescript";
import { resolveDefaultCommandShell } from "../../src/runtime/commandShell.js";

test("D-X08 built module resolves Playwright from nested installed dependencies outside checkout cwd", async t => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-installed-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const packageRoot = join(root, "node_modules", "@pilotdeck", "protocols");
  const project = join(root, "unrelated-project");
  await mkdir(project);
  const moduleDir = join(packageRoot, "dist", "src", "mcp", "runtime");
  const peerRoot = join(root, "node_modules", "@playwright");
  await mkdir(moduleDir, { recursive: true }); await mkdir(peerRoot, { recursive: true });
  await writeFile(join(packageRoot, "package.json"), JSON.stringify({ type: "module" }));
  const require = createRequire(import.meta.url);
  await symlink(dirname(require.resolve("@playwright/mcp/package.json")), join(peerRoot, "mcp"));
  // Compile the original module and its small local runtime dependency chain.
  const files = ["src/mcp/runtime/projectMcpSpec.ts", "src/tool/catchLogging.ts", "src/agent/runtime/observation/RuntimeObservation.ts"];
  for (const file of files) {
    const output = join(packageRoot, "dist", file.replace(/\.ts$/, ".js"));
    await mkdir(dirname(output), { recursive: true });
    const source = await readFile(new URL(`../../${file}`, import.meta.url), "utf8");
    await writeFile(output, ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext } }).outputText);
  }
  const runner = join(root, "probe.mjs");
  await writeFile(runner, `import {patchProjectScopedMcpSpec} from ${JSON.stringify(pathToFileURL(join(moduleDir, "projectMcpSpec.js")).href)};
const spec=patchProjectScopedMcpSpec({id:'browser-use',transport:'stdio',command:'__PILOTDECK_NODE_EXECUTABLE__',args:['__PILOTDECK_PLAYWRIGHT_MCP_ENTRYPOINT__','--help']},process.cwd(),process.cwd());
console.log(JSON.stringify(spec));`);
  const env = { ...process.env, NODE_OPTIONS: "" };
  delete env.PILOTDECK_RUNTIME_ROOT;
  const { stdout } = await promisify(execFile)(process.execPath, [runner], { cwd: project, env });
  const spec = JSON.parse(stdout);
  await access(spec.args[0]);
  assert.equal(spec.command, process.execPath);
  assert.ok(spec.args[0].includes("@playwright"));
  const help = await promisify(execFile)(spec.command, spec.args, { cwd: root, env, timeout: 10000 });
  assert.match(help.stdout, /Usage|Options/);
  await mkdir(join(packageRoot, "scripts"));
  await writeFile(join(packageRoot, "scripts", "install-asr.mjs"), 'console.log("original installer " + process.execPath);');
  const { getPilotDeckInstallCommand } = await import(pathToFileURL(join(moduleDir, "projectMcpSpec.js")).href);
  const previousRoot = process.env.PILOTDECK_RUNTIME_ROOT;
  try {
    process.env.PILOTDECK_RUNTIME_ROOT = packageRoot;
    const shell = resolveDefaultCommandShell();
    const installed = await promisify(execFile)(shell.shell, shell.args(getPilotDeckInstallCommand()), { cwd: project, env });
    assert.match(installed.stdout, /original installer/);
  } finally {
    if (previousRoot === undefined) delete process.env.PILOTDECK_RUNTIME_ROOT;
    else process.env.PILOTDECK_RUNTIME_ROOT = previousRoot;
  }
  t.diagnostic(JSON.stringify({ dependencyEntrypoint: spec.args[0], originalBuiltinEnabled: true }));
});
