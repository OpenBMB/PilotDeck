import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { WebSocketServer } from "ws";
import { GatewayWsConnection } from "../../src/gateway/server/GatewayWsConnection.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { createProjectId } from "../../src/pilot/paths.js";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("C remediation existing public examples execute from installed exports against default Gateway",
  { timeout: 60_000, skip: !process.env.C_REMEDIATION_SDK_ROOT }, async t => {
    const consumer = resolve(process.env.C_REMEDIATION_SDK_ROOT!);
    const artifactRoot = await mkdtemp(join(tmpdir(), "C-public-examples-"));
    const scripts = join(consumer, `C-examples-${Date.now()}`);
    await mkdir(scripts);
    let currentExample = "", stage = 0;
    let abortChild: (() => void) | undefined;
    const model = new ChainModel(async function* (request, _index, options) {
      stage++;
      if (currentExample === "abort") {
        abortChild?.();
        const signal = options?.signal;
        if (!signal?.aborted) await new Promise<void>(done => signal?.addEventListener("abort", () => done(), { once: true }));
        throw signal?.reason ?? new Error("C example abort");
      }
      if (stage === 1 && currentExample === "permission") {
        yield* toolResponse("read_file", { file_path: "C-example.txt" }); return;
      }
      if (stage === 1 && currentExample === "plugins") {
        yield* toolResponse("read_skill", { skillName: "C-example-plugin:demo" }); return;
      }
      if (stage === 1 && currentExample === "terminal-dialog") {
        yield* toolResponse("request_user_input", { prompt: "C terminal value?" }); return;
      }
      if (stage === 1 && ["mcp-tool", "mcp-resource"].includes(currentExample)) {
        const suffix = currentExample === "mcp-tool" ? "__lookup_status" : "__lookup_ticket";
        const selected = request.tools?.find(tool => tool.name.endsWith(suffix));
        assert.ok(selected, `${currentExample} did not configure its original MCP tool`);
        yield* toolResponse(selected.name, currentExample === "mcp-tool" ? { id: "PDX-123" } : { key: "PDX-123" }); return;
      }
      if (currentExample === "permission") assert.ok(JSON.stringify(request).includes("C public read effect"));
      if (currentExample === "mcp-tool") assert.ok(JSON.stringify(request).includes("status:PDX-123"));
      if (currentExample === "mcp-resource") assert.ok(JSON.stringify(request).includes("Ticket PDX-123"));
      if (currentExample === "plugins") assert.ok(JSON.stringify(request).includes("C_PLUGIN_ACTUAL_CONTENT"));
      if (currentExample === "terminal-dialog") assert.ok(JSON.stringify(request).includes("C terminal answer"));
      yield* textResponse('{"summary":"C public example response"}');
    });
    const fixture = await createChainFixture("C-public-examples", model, false);
    const projectRoot = await realpath(fixture.root);
    await writeFile(join(projectRoot, "C-example.txt"), "C public read effect");
    const plugin = join(projectRoot, "C-example-plugin");
    await mkdir(join(plugin, "skills", "demo"), { recursive: true });
    await writeFile(join(plugin, "plugin.json"), JSON.stringify({ name: "C-example-plugin", version: "1.0.0", skills: ["./skills/demo"] }));
    await writeFile(join(plugin, "skills", "demo", "SKILL.md"), "---\nname: C-example-skill\ndescription: C public plugin skill\n---\nC_PLUGIN_ACTUAL_CONTENT\n");
    await fixture.local.dispose();
    const registration = join(fixture.pilotHome, "projects", createProjectId(projectRoot));
    await mkdir(registration, { recursive: true }); await writeFile(join(registration, ".cwd"), projectRoot);
    const local = createLocalGateway({ projectRoot, pilotHome: fixture.pilotHome, fallbackProjectRoot: projectRoot,
      __testModelFactory: () => model,
      sessionTitleProviderFactory: () => ({ providerId: "C-null-title", generate: async () => null }),
      env: { ...process.env, PILOT_HOME: fixture.pilotHome, PILOTDECK_TELEMETRY_DISABLED: "1" } });
    const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    server.on("connection", socket => new GatewayWsConnection({
      onMessage: handler => socket.on("message", data => handler(data.toString())), onClose: handler => socket.on("close", handler),
      sendText: message => socket.send(message), close: (code, reason) => socket.close(code, reason),
    }, { token: "local-fixture", serverVersion: "C-public-examples", gateway: local.gateway }));
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const endpoint = `ws://127.0.0.1:${address.port}`;
    t.after(async () => {
      for (const socket of server.clients) socket.terminate();
      await new Promise<void>(done => server.close(() => done()));
      await local.dispose();
      await fixture.dispose();
    });
    const records: { name: string; exitCode: number | null; stdout: string; stderr: string }[] = [];
    const names = process.env.C_REMEDIATION_EXAMPLES?.split(",")
      ?? ["basic-run", "streaming", "resume-fork", "structured-output", "last-turn-replacement", "task-budget"];
    await copyFile(resolve("packages/sdk/examples/budget-hook.mjs"), join(scripts, "budget-hook.mjs"));
    for (const name of names) {
      currentExample = name; stage = 0;
      await copyFile(resolve(`packages/sdk/examples/${name}.mjs`), join(scripts, `${name}.mjs`));
      const record = await new Promise<(typeof records)[number]>((done, reject) => {
        const child = spawn(process.execPath, [join(scripts, `${name}.mjs`)], {
          cwd: projectRoot, env: { ...process.env, NODE_OPTIONS: "", PILOTDECK_PROJECT_KEY: projectRoot,
            PILOTDECK_SDK_GATEWAY_URL: endpoint, PILOTDECK_SDK_AUTH_TOKEN: "local-fixture", PILOTDECK_SDK_PLUGIN_PATH: plugin },
          stdio: ["pipe", "pipe", "pipe"],
        });
        abortChild = () => { child.kill("SIGINT"); };
        let stdout = "", stderr = "";
        let answered = false;
        const answer = () => {
          if (name === "terminal-dialog" && !answered && `${stdout}${stderr}`.includes("C terminal value?")) {
            answered = true; child.stdin.write("C terminal answer\n");
          }
        };
        child.stdout.on("data", chunk => { stdout += String(chunk); answer(); });
        child.stderr.on("data", chunk => { stderr += String(chunk); answer(); });
        const timeout = setTimeout(() => { child.kill("SIGKILL"); }, 10_000);
        child.once("error", error => { clearTimeout(timeout); reject(error); });
        child.once("exit", exitCode => { clearTimeout(timeout); done({ name, exitCode, stdout, stderr }); });
      });
      records.push(record);
      await writeFile(join(artifactRoot, "examples.json"), JSON.stringify({ consumer, records, requests: model.requests,
        boundary: "Exact public scripts, installed package exports, default local Gateway and deterministic injected model; no remote provider" }, null, 2));
      assert.equal(record.exitCode, 0, `${name}: ${record.stderr}`);
      assert.ok(record.stdout.length > 0, `${name} produced no result`);
      if (name === "task-budget") {
        assert.ok(record.stdout.includes("Invocation cost is unknown."));
        assert.ok(record.stdout.includes("agent_unsupported_feature"));
        assert.ok(/status:\s*'failed'/.test(record.stdout));
        assert.equal(stage, 1, "unknown accounting must stop the caller's budget after the first invocation");
      } else assert.ok(!/result_unknown|"status"\s*:\s*"failed"|status:\s*'failed'/.test(record.stdout), `${name} returned an unsuccessful result: ${record.stdout}`);
      if (name === "abort") assert.equal(JSON.parse(record.stdout).status, "aborted");
      if (["permission", "mcp-tool", "mcp-resource", "plugins", "terminal-dialog"].includes(name)) assert.equal(stage, 2, `${name} must execute its actual tool`);
      if (name === "structured-output") {
        const output: unknown = JSON.parse(record.stdout);
        assert.equal((typeof output === "string" ? JSON.parse(output) : output).summary, "C public example response");
      }
      if (name === "resume-fork") assert.notEqual(JSON.parse(record.stdout).fork.sessionId, JSON.parse(record.stdout).resumed);
    }
    t.diagnostic(`artifact: ${join(artifactRoot, "examples.json")}`);
  });
