import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse as parseYaml } from "yaml";
import { parseModuleWebProfileSettings, SOP_MANAGEMENT_OPERATIONS } from "../../src/pilot/config/moduleWebProfileSettings.mjs";
import { parseModulesConfig } from "../../src/pilot/config/parseModulesConfig.js";
import type { PilotConfigDiagnostic } from "../../src/pilot/config/types.js";

test("Web profile parser preserves all three original profiles without enabling native settings", () => {
  const profiles = ["formal-host", "replacement-knowledge", "native-five-staffdeck"];
  for (const name of profiles) {
    const file = `products/pilotdeck-staffdeck-sop/profiles/${name}.yaml`;
    const body = readFileSync(file);
    const modules = parseYaml(body.toString()).modules;
    const original = structuredClone(modules);
    const result = parseModuleWebProfileSettings(modules);
    assert.deepEqual(result.diagnostics, []);
    if (name === "formal-host") assert.equal(result.settings.knowledge?.defaultBaseId, "kb_preset_data_001");
    if (name === "replacement-knowledge") assert.equal(result.settings.knowledge?.resultLimit, 3);
    if (name === "native-five-staffdeck") {
      assert.deepEqual(result.settings.sop?.management.methods, SOP_MANAGEMENT_OPERATIONS);
      assert.equal(result.settings.sop?.management.apiKeyEnv, "STAFFDECK_SOP_MANAGEMENT_API_KEY");
    }
    const diagnostics: PilotConfigDiagnostic[] = [];
    const native = parseModulesConfig(modules, "/unused-profile-home", diagnostics, {});
    assert.equal(diagnostics.some(row => row.severity === "fatal"), false);
    assert.equal(diagnostics.some(row => row.path === "modules.sop.management"), false);
    assert.equal(Object.hasOwn(native?.knowledge ?? {}, "defaultBaseId"), false);
    assert.equal(Object.hasOwn(native?.knowledge ?? {}, "resultLimit"), false);
    assert.equal(Object.hasOwn(native?.sop ?? {}, "management"), false);
    assert.deepEqual(modules, original);
    assert.deepEqual(readFileSync(file), body);
  }
});

test("Web settings keep literals and Env names separate, own outputs and filter methods compatibly", () => {
  const raw = { knowledge: { defaultBaseId: " base ", resultLimit: 3 }, sop: { management: {
    enabled: true, endpoint: " https://example.invalid/api ", endpointEnv: "MISSING_ENDPOINT",
    apiKeyEnv: "MISSING_KEY", credentialId: " original ", credentialIdEnv: "MISSING_CREDENTIAL",
    agentId: " target ", agentIdEnv: "MISSING_AGENT", timeoutMs: 1500,
    methods: ["publish", "unknown", "list", "publish", 3],
  } } };
  const original = structuredClone(raw);
  const result = parseModuleWebProfileSettings(raw);
  assert.deepEqual(result.settings.knowledge, { defaultBaseId: "base", resultLimit: 3 });
  assert.deepEqual(result.settings.sop?.management, {
    enabled: true, endpoint: "https://example.invalid/api", endpointEnv: "MISSING_ENDPOINT",
    apiKeyEnv: "MISSING_KEY", credentialId: "original", credentialIdEnv: "MISSING_CREDENTIAL",
    agentId: "target", agentIdEnv: "MISSING_AGENT", timeoutMs: 1500, methods: ["publish", "list"],
  });
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.severity, row.path]),
    [["MODULE_WEB_METHODS_FILTERED", "warning", "modules.sop.management.methods"]]);
  result.settings.sop!.management.methods!.push("archive");
  assert.deepEqual(raw, original);
});

test("absent disabled and credential-free Web settings need no runtime prerequisites", () => {
  for (const raw of [undefined, null, {}, { sop: { enabled: false } }]) {
    assert.deepEqual(parseModuleWebProfileSettings(raw), { settings: {}, diagnostics: [] });
  }
  for (const management of [{}, { enabled: false }, { enabled: true, methods: [] },
    { enabled: true, apiKeyEnv: "NOT_PRESENT", methods: ["list"] }]) {
    assert.deepEqual(parseModuleWebProfileSettings({ sop: { management } }).diagnostics, []);
  }
  const diagnostics: PilotConfigDiagnostic[] = [];
  const native = parseModulesConfig({ sop: { enabled: false, management: { enabled: true, apiKeyEnv: "NOT_PRESENT" } } },
    "/unused-profile-home", diagnostics, {});
  assert.equal(native?.sop, undefined);
  assert.deepEqual(diagnostics, []);
});

test("invalid Web fields emit exact diagnostics without exposing supplied values", () => {
  const cases: Array<[unknown, string]> = [
    [{ knowledge: { defaultBaseId: " " } }, "modules.knowledge.defaultBaseId"],
    ...[null, "3", 0, -1, 1.5, Infinity, NaN].map(value => [{ knowledge: { resultLimit: value } }, "modules.knowledge.resultLimit"] as [unknown, string]),
    [{ sop: { management: null } }, "modules.sop.management"],
    [{ sop: { management: { enabled: "true" } } }, "modules.sop.management.enabled"],
    [{ sop: { management: { endpoint: "bad-private-value" } } }, "modules.sop.management.endpoint"],
    [{ sop: { management: { endpointEnv: "bad-private-value" } } }, "modules.sop.management.endpointEnv"],
    [{ sop: { management: { timeoutMs: "1000" } } }, "modules.sop.management.timeoutMs"],
    [{ sop: { management: { methods: "publish" } } }, "modules.sop.management.methods"],
  ];
  for (const [raw, path] of cases) {
    const { diagnostics } = parseModuleWebProfileSettings(raw);
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0]!.path, path);
    assert.equal(diagnostics[0]!.code, "MODULE_WEB_PROFILE_INVALID");
    assert.equal(diagnostics[0]!.severity, "fatal");
    assert.equal(JSON.stringify(diagnostics).includes("bad-private-value"), false);
  }
  const diagnostics: PilotConfigDiagnostic[] = [];
  parseModulesConfig({ knowledge: { enabled: false, resultLimit: "bad-private-value" } }, "/unused", diagnostics, {});
  assert.deepEqual(diagnostics.map(row => row.code), ["MODULE_WEB_PROFILE_INVALID"]);
});
