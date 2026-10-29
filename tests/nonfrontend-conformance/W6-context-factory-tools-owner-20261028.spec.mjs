import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { PluginContributionAuthority } from "../../src/cli/PluginContributionAuthority.ts";
import { ProjectRuntimeRegistry } from "../../src/cli/ProjectRuntimeRegistry.ts";
import { createLocalGateway } from "../../src/cli/createLocalGateway.ts";

const config = `schemaVersion: 1
agent: { model: test/test }
router: { enabled: false }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: test-only
      models: { test: {} }
`;

function model() {
  return {
    async *stream(request) {
      yield { type: "request_started", provider: request.provider, model: request.model };
      yield { type: "message_start", role: "assistant" };
      yield { type: "text_delta", text: "ok" };
      yield { type: "message_end", finishReason: "stop" };
    },
    async complete() { return { role: "assistant", content: [], finishReason: "stop" }; },
    getCapabilities: () => ({ maxContextTokens: 128_000, maxOutputTokens: 8_192, supportsToolUse: true,
      supportsPromptCaching: false, supportsReasoning: false, supportsVision: false, supportsAudio: false,
      supportsImages: false }),
    getMultimodal: () => ({ input: ["text"] }),
    getProviderProtocol: () => "openai",
    getProviderBaseUrl: () => undefined,
  };
}

test("context factory keeps borrowed provider ownership through outer rollback", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "w6-context-factory-project-"));
  const pilotHome = await mkdtemp(join(tmpdir(), "w6-context-factory-home-"));
  await mkdir(join(projectRoot, ".pilotdeck"), { recursive: true });
  await writeFile(join(projectRoot, ".pilotdeck", "pilotdeck.yaml"), config);
  let instructionDisposals = 0;
  const instructionStorage = {
    async readText() { return ""; },
    async readDirectory() { return []; },
    dispose() { instructionDisposals += 1; },
  };
  const invalidSpill = { async writeTextIfAbsent() { return { created: true }; } };
  const authority = new PluginContributionAuthority(join(pilotHome, "authority.sqlite"));
  const registry = new ProjectRuntimeRegistry({
    pluginContributionAuthority: authority,
    fallbackProjectRoot: projectRoot,
    pilotHome,
    env: { PILOT_HOME: pilotHome, HOME: pilotHome, PILOTDECK_TELEMETRY_ENABLED: "0" },
    permissionMode: "bypassPermissions",
    permissionTimeoutMs: 1_000,
    elicitationTimeoutMs: 1_000,
    now: () => new Date(),
    telemetry: {},
    sessionCatalog: { list: async () => [] },
    continuations: {},
    builtinPlugins: [],
    buildBrowserUseArgs: args => args,
    contextStorage: { instructionStorage, toolResultSpill: invalidSpill },
    modelFactory: model,
  });
  let failedBundle;
  try {
    assert.throws(() => registry.resolve(projectRoot), /toolResultSpill requires method copyFileIfAbsent/);
    failedBundle = [...registry.resourceBundles][0];
    const before = failedBundle.getModuleAssemblySnapshot();
    assert.ok(before.bindings.some(binding => binding.value === instructionStorage));
    assert.ok(before.records.some(record => record.moduleId === "project.instructionStorage"));
    assert.equal(instructionDisposals, 0);
    await registry.disposeProjectRuntimes();
    const after = failedBundle.getModuleAssemblySnapshot();
    assert.deepEqual(after.records, []);
    assert.deepEqual(after.bindings, []);
    assert.equal(instructionDisposals, 0);
  } finally {
    await registry.disposeProjectRuntimes().catch(() => {});
    authority.releaseAfterDrain();
    await rm(projectRoot, { recursive: true, force: true });
    await rm(pilotHome, { recursive: true, force: true });
  }
});

test("session tool catalogue records enter the published session snapshot", async () => {
  const projectRoot = await mkdtemp(join(tmpdir(), "w6-tools-owner-project-"));
  await writeFile(join(projectRoot, "pilotdeck.yaml"), config);
  const captures = [];
  const local = createLocalGateway({
    projectRoot,
    pilotHome: projectRoot,
    builtinPlugins: [],
    env: { PILOT_HOME: projectRoot, HOME: projectRoot, PILOTDECK_TELEMETRY_ENABLED: "0" },
    permissionMode: "bypassPermissions",
    __testObserveModuleAssemblyRecords: records => captures.push(records),
    __testModelFactory: model,
  });
  try {
    const events = [];
    for await (const event of local.gateway.submitTurn({ sessionKey: "tools-owner-session", projectKey: projectRoot,
      channelKey: "test", message: "publish the selected tool graph" })) events.push(event);
    assert.ok(events.some(event => event.type === "turn_completed" && event.resultType === "success"));
    const latest = captures.at(-1) ?? [];
    const ids = new Set(latest.map(record => record.instanceId));
    assert.ok(ids.has("session-tool-catalogue"));
    assert.ok(ids.has("session-mcp-composer"));
    assert.ok(ids.has("session-extension-resolver"));
  } finally {
    await local.dispose();
    await rm(projectRoot, { recursive: true, force: true });
  }
});
