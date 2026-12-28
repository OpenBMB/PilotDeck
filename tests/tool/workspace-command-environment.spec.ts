import assert from "node:assert/strict";
import test from "node:test";
import { mkdir, mkdtemp, readdir, realpath, rm, stat } from "node:fs/promises";
import path from "node:path";
import { AgentLoop, prepareTurnEnvironment } from "../../src/agent/loop/AgentLoop.js";
import { sessionWorkDirectory } from "../../src/agent/runtime/toolDefaults.js";
import type { AgentRouterRuntime } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import { createDefaultPermissionContext, PermissionRuntime } from "../../src/permission/index.js";
import { BackgroundTaskRuntime } from "../../src/task/runtime/BackgroundTaskRuntime.js";
import { createBashTool } from "../../src/tool/builtin/bash.js";
import { createExecuteCodeTool } from "../../src/tool/builtin/executeCode.js";
import { createTaskCreateTool, createTaskWaitTool } from "../../src/tool/builtin/taskTools.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";
import { ConcurrentToolScheduler, ToolRegistry, ToolRuntime } from "../../src/tool/index.js";
import { resolveDefaultCommandShell } from "../../src/runtime/commandShell.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

test("Windows literal /tmp failure diagnoses the original file and recovers through shared temp", {
  skip: process.platform !== "win32" ? "Requires real Windows Git Bash and native Python" : false,
}, async t => {
  assert.equal(resolveDefaultCommandShell().kind, "bash", "This regression requires Git Bash on Windows.");
  const artifactRoot = path.resolve("artifacts");
  await mkdir(artifactRoot, { recursive: true });
  const cwd = await mkdtemp(path.join(artifactRoot, "windows-tmp-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const context: PilotDeckToolRuntimeContext = {
    cwd, sessionId: "windows-tmp", turnId: "probe", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd, mode: "bypassPermissions" }),
    resolveCommandEnv: () => prepareTurnEnvironment(process.env, cwd, "windows-tmp", "probe"),
    executeTool: async () => { throw new Error("No nested tools expected."); },
  };
  const shell = await createBashTool().execute({
    command: `cygpath -w /tmp`,
  }, context);
  const gitBashTmp = shell.data!.stdout.trim();
  assert.ok(path.win32.isAbsolute(gitBashTmp));
  const python = await createExecuteCodeTool().execute({
    code: [
      "import json, pathlib, tempfile",
      `bash_tmp = pathlib.Path(${JSON.stringify(gitBashTmp)})`,
      "literal_tmp = pathlib.Path('/tmp').resolve()",
      "print(json.dumps({'same_literal_path': str(bash_tmp.resolve()).casefold() == str(literal_tmp).casefold(), 'temp': tempfile.gettempdir()}))",
    ].join("\n"),
    timeout_seconds: 20,
  }, context);
  assert.equal(python.data?.status, "success", python.data?.error);
  const report = JSON.parse(python.data!.output.trim());
  assert.equal(await realpath(report.temp), await realpath(sessionWorkDirectory(cwd, "windows-tmp")));
  const filename = `pilotdeck-tmp-regression-${process.pid}-${Date.now()}.json`;
  const nativeFile = path.join(gitBashTmp, filename);
  t.after(() => rm(nativeFile, { force: true }));
  const written = await createBashTool().execute({
    command: `printf '{"source":"git-bash"}' > /tmp/${filename}`,
  }, context);
  assert.equal(written.data?.exitCode, 0);
  const literal = await createExecuteCodeTool().execute({
    code: `from pathlib import Path\nprint(Path('/tmp/${filename}').read_text())`,
  }, context);
  if (report.same_literal_path) {
    assert.equal(literal.data?.status, "success", literal.data?.error);
    assert.equal(literal.data?.path_diagnostic, undefined);
  } else {
    assert.equal(literal.data?.status, "error");
    assert.equal(literal.data?.path_diagnostic?.code, "windows_tmp_path_mismatch");
    assert.equal(await realpath(literal.data!.path_diagnostic!.gitBashPath!), await realpath(nativeFile));
    const recovered = await createExecuteCodeTool().execute({
      code: `from pathlib import Path\nprint(Path(${JSON.stringify(literal.data!.path_diagnostic!.gitBashPath)}).read_text())`,
    }, context);
    assert.equal(recovered.data?.status, "success", recovered.data?.error);
    assert.deepEqual(JSON.parse(recovered.data!.output.trim()), { source: "git-bash" });
    await assert.rejects(createBashTool().execute({
      command: `python -c "from pathlib import Path; print(Path('/tmp/${filename}').read_text())"`,
    }, context), (error: unknown) => {
      assert.match(String(error), /Windows native Python and Git Bash/);
      return true;
    });
  }
  const sharedWrite = await createBashTool().execute({
    command: `printf '{"shared":true}' > "$TMPDIR/agents.json"`,
  }, context);
  assert.equal(sharedWrite.data?.exitCode, 0);
  const sharedRead = await createExecuteCodeTool().execute({
    code: "import pathlib, tempfile\nprint((pathlib.Path(tempfile.gettempdir()) / 'agents.json').read_text())",
  }, context);
  assert.equal(sharedRead.data?.status, "success", sharedRead.data?.error);
  assert.deepEqual(JSON.parse(sharedRead.data!.output.trim()), { shared: true });
});

test("AgentLoop applies the same default cwd to files and commands across turns", async t => {
  const artifactRoot = path.resolve("artifacts");
  await mkdir(artifactRoot, { recursive: true });
  const project = await mkdtemp(path.join(artifactRoot, "tool-defaults-"));
  t.after(() => rm(project, { recursive: true, force: true }));
  const expectedCwd = project;
  const observed: string[] = [];
  const registry = new ToolRegistry();
  registry.register({
    name: "probe", description: "Integration fixture", kind: "custom",
    inputSchema: { type: "object" }, isReadOnly: () => false, isConcurrencySafe: () => false,
    execute: async (_input, context) => {
      observed.push(context.cwd);
      assert.equal(context.cwd, expectedCwd);
      assert.equal(context.permissionContext.cwd, expectedCwd);
      assert.deepEqual(context.permissionContext.additionalWorkingDirectories, []);
      const permissionContext = {
        ...context, permissionMode: "default" as const,
        permissionContext: { ...context.permissionContext, mode: "default" as const, canPrompt: true },
      };
      const permission = new PermissionRuntime();
      const writeTool = createWriteFileTool();
      assert.equal((await permission.decide(writeTool, { file_path: "approval.json", content: "{}" }, permissionContext, "write")).type, "ask");
      assert.equal((await writeTool.checkPermissions!({ file_path: "../outside.json", content: "{}" }, permissionContext)).type, "ask");
      assert.equal((await writeTool.checkPermissions!({ file_path: ".git/config", content: "{}" }, permissionContext)).type, "deny");
      assert.equal(context.env?.PILOTDECK_PROJECT_DIR, project);
      assert.equal((await stat(context.cwd)).isDirectory(), true);
      if (context.turnId === "first") {
        await assert.rejects(stat(sessionWorkDirectory(project, context.sessionId)), { code: "ENOENT" });
      }
      const filename = `${context.turnId}.json`;
      const written = await createWriteFileTool().execute({
        file_path: filename, content: '{"ok":true}',
      }, context);
      assert.equal(written.data?.filePath, path.join(expectedCwd, filename));
      const shell = await createBashTool().execute({ command: `cat ${filename}` }, context);
      assert.deepEqual(JSON.parse(shell.data!.stdout), { ok: true });
      const fromShell = await createBashTool().execute({
        command: `printf '{"shell":true}' > ${context.turnId}-shell.json`,
      }, context);
      assert.equal(fromShell.data?.exitCode, 0);
      const read = await createReadFileTool().execute({
        file_path: `${context.turnId}-shell.json`,
      }, context);
      assert.ok(read.content.some(block => block.type === "text" && block.text.includes('"shell":true')));
      return { content: [{ type: "text", text: "verified" }] };
    },
  });
  let requests = 0;
  const router: AgentRouterRuntime = {
    decide: async ({ request }) => ({
      provider: request.provider, model: request.model, scenarioType: "default",
      isSubagent: false, orchestrating: false, resolvedFrom: "explicit", mutations: {},
    }),
    execute: async function* () {
      yield { type: "message_start", role: "assistant" };
      if (++requests % 2 === 1) {
        yield { type: "tool_call_start", id: "probe", name: "probe" };
        yield { type: "tool_call_end", toolCall: { id: "probe", name: "probe", input: {} } };
        yield { type: "message_end", finishReason: "tool_call" };
      } else {
        yield { type: "text_delta", text: "done" };
        yield { type: "message_end", finishReason: "stop" };
      }
    },
    stream: async function* () { throw new Error("Unexpected model call"); },
  };
  const loop = new AgentLoop({
    provider: "test", model: "test", cwd: project, permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: project, mode: "bypassPermissions" }),
  }, {
    router,
    context: {
      prepareForModel: async input => {
        assert.equal(input.cwd, expectedCwd);
        return { messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] };
      },
    },
    tools: { registry, scheduler: new ConcurrentToolScheduler(new ToolRuntime(registry, new PermissionRuntime()), registry) },
  });
  for (const turnId of ["first", "second"]) {
    for await (const event of loop.run({
      sessionId: "defaults-session", turnId, maxTurns: 2,
      messages: [{ role: "user", content: [{ type: "text", text: "run" }] }],
    })) {
      if (event.type === "tool_result") assert.equal(event.result.type, "success", JSON.stringify(event.result));
    }
  }
  assert.deepEqual(observed, [expectedCwd, expectedCwd]);
  assert.deepEqual((await readdir(expectedCwd)).sort(), [
    ".pilotdeck", "first-shell.json", "first.json", "second-shell.json", "second.json",
  ]);
});

test("ordinary relative JSON outputs intentionally resolve at the project root", async t => {
  const artifactRoot = path.resolve("artifacts");
  await mkdir(artifactRoot, { recursive: true });
  const cwd = await mkdtemp(path.join(artifactRoot, "original-cwd-repro-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const context: PilotDeckToolRuntimeContext = {
    cwd, sessionId: "original-example", turnId: "fallback",
    permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({
      cwd, mode: "bypassPermissions", canPrompt: false, bypassAvailable: true,
    }),
    resolveCommandEnv: () => prepareTurnEnvironment(process.env, cwd, "original-example", "fallback"),
    executeTool: async () => { throw new Error("No nested tools expected."); },
  };
  // Synthetic CLI output, but the shell redirections are the original fallback.
  const files = ["agents_tmp.json", "kb_tmp.json", "avail_tmp.json", "res_tmp.json", "run_input.json", "run_input2.json"];
  const written = await createBashTool().execute({
    command: files.map(name => `printf '{"input":"synthetic"}' > ${name}`).join("\n"),
  }, context);
  assert.equal(written.data?.exitCode, 0);
  const read = await createExecuteCodeTool().execute({
    code: [
      "import json, os, pathlib, tempfile",
      `names = ${JSON.stringify(files)}`,
      "for name in names:",
      "    assert json.loads(pathlib.Path(name).read_text()) == {'input': 'synthetic'}",
      "work = pathlib.Path(os.environ['PILOTDECK_WORK_DIR'])",
      "assert all(not (work / name).exists() for name in names)",
      "print(json.dumps({'files_in_cwd': names, 'cwd': os.getcwd(), 'temp': tempfile.gettempdir()}))",
    ].join("\n"),
    timeout_seconds: 20,
  }, context);
  assert.equal(read.data?.status, "success", read.data?.error);
  const report = JSON.parse(read.data!.output.trim());
  assert.deepEqual(report.files_in_cwd, files);
  assert.equal(await realpath(report.cwd), await realpath(context.cwd));
  assert.equal(await realpath(report.temp), await realpath(sessionWorkDirectory(cwd, "original-example")));
  assert.deepEqual((await readdir(cwd)).sort(), [".pilotdeck", ...files].sort());
  t.diagnostic(`All ${files.length} relative JSON outputs resolve at the project root; Python reads them from the same cwd (${process.platform}).`);
});

test("real Bash, Python and background jobs share cwd and a prepared temporary directory", async t => {
  // Background tasks intentionally unref their handles in the standalone host.
  const keepAlive = setInterval(() => {}, 1000);
  t.after(() => clearInterval(keepAlive));
  const artifactRoot = path.resolve("artifacts");
  await mkdir(artifactRoot, { recursive: true });
  const root = await mkdtemp(path.join(artifactRoot, "command-env-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, "project with spaces");
  await mkdir(cwd);
  const resolveCommandEnv = () => prepareTurnEnvironment(
    process.env, cwd, "session:example", "turn:example",
  );
  const context: PilotDeckToolRuntimeContext = {
    cwd, sessionId: "session:example", turnId: "turn:example",
    permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({
      cwd, mode: "bypassPermissions", canPrompt: false, bypassAvailable: true,
    }),
    resolveCommandEnv,
    executeTool: async () => { throw new Error("No nested tools expected."); },
  };
  const workDir = sessionWorkDirectory(cwd, "session:example");
  await assert.rejects(stat(workDir), { code: "ENOENT" });

  // No mkdir in the command: the production environment resolver must prepare it.
  const bash = await createBashTool().execute({
    command: `printf '{"agents":[{"id":"example"}]}' > "$TMPDIR/agents.json"`,
  }, context);
  assert.equal(bash.data?.exitCode, 0);

  const python = await createExecuteCodeTool().execute({
    code: [
      "import json, os, pathlib, sys, tempfile",
      "work = pathlib.Path(os.environ['PILOTDECK_WORK_DIR'])",
      "assert json.loads((work / 'agents.json').read_text())['agents'][0]['id'] == 'example'",
      "with tempfile.NamedTemporaryFile(mode='w', delete=False) as f:",
      "    json.dump({'ok': True}, f)",
      "    temporary_file = f.name",
      "script = work / 'background.py'",
      "script.write_text('import json, os, tempfile\\nprint(json.dumps({\"cwd\": os.getcwd(), \"temp\": tempfile.gettempdir()}))\\n')",
      "print(json.dumps({'cwd': os.getcwd(), 'temp': tempfile.gettempdir(), 'file': temporary_file, 'script': __file__, 'python': sys.executable}))",
    ].join("\n"),
    timeout_seconds: 20,
  }, context);
  assert.equal(python.data?.status, "success", python.data?.error);
  const report = JSON.parse(python.data!.output.trim());
  assert.equal(await realpath(report.cwd), await realpath(cwd));
  assert.equal(await realpath(report.temp), await realpath(workDir));
  assert.equal(await realpath(path.dirname(report.file)), await realpath(workDir));
  assert.equal(path.dirname(path.dirname(report.script)), workDir);

  const readBack = await createBashTool().execute({
    command: `cat "$TMPDIR/agents.json"`,
  }, context);
  assert.deepEqual(JSON.parse(readBack.data!.stdout), { agents: [{ id: "example" }] });

  const tasks = new BackgroundTaskRuntime();
  t.after(() => tasks.killAll());
  const executable = report.python.replaceAll("\\", "/").replaceAll("'", "'\\''");
  const started = await createTaskCreateTool(tasks).execute({
    command: `'${executable}' "$TMPDIR/background.py"`, lifecycle: "finite",
  }, context);
  const waited = await createTaskWaitTool(tasks).execute({
    taskId: started.data!.taskId, timeoutMs: 20_000,
  }, context);
  assert.equal(waited.data?.status, "completed", waited.data?.content);
  const background = JSON.parse(waited.data!.content.trim());
  assert.equal(await realpath(background.cwd), await realpath(cwd));
  assert.equal(await realpath(background.temp), await realpath(workDir));
  assert.deepEqual(await readdir(cwd), [".pilotdeck"]);
  assert.equal((await readdir(workDir)).some(name => name.startsWith("pilotdeck_execute_code_")), false);
  t.diagnostic(`Bash -> Python -> Bash JSON round trip passed; background Python shares cwd and temp; workspace root contains only .pilotdeck (${process.platform}).`);
});
