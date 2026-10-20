import assert from "node:assert/strict";
import test from "node:test";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../src/composition/moduleAssembly.js";
import {
  sdkClientAssemblyRecords, sdkServerAssemblyRecords, validateSdkModuleAssembly,
  type SdkModuleAssemblyRecord,
} from "../../packages/sdk/src/module-assembly.js";

const transport = { connect() {}, request() {}, stream() {}, close() {} };
const records = sdkClientAssemblyRecords("query", transport, true);

test("SDK private records have the host field shape and identical pure ordering/freezing", () => {
  const hostRecords: readonly ModuleAssemblyRecord[] = records;
  const sdkRecords: readonly SdkModuleAssemblyRecord[] = hostRecords;
  for (const selected of [sdkRecords, ...["hooks", "mcp"].map(kind => sdkServerAssemblyRecords(kind as "hooks" | "mcp"))]) {
    const sdk = validateSdkModuleAssembly(selected);
    const host = validateModuleAssembly(selected);
    assert.deepEqual(sdk, host);
    assert.equal(Object.isFrozen(sdk), Object.isFrozen(host));
    assert.equal(Object.isFrozen(sdk[0]!.lifecycle), true);
  }
});

test("SDK and host validators reject the same malformed declarations and capability/dependency graphs", () => {
  const cases: Array<(records: ModuleAssemblyRecord[]) => ModuleAssemblyRecord[]> = [
    values => [{ ...values[0]!, owner: "" }, values[1]!],
    values => [values[0]!, { ...values[1]!, instanceId: values[0]!.instanceId }],
    values => [values[0]!, { ...values[1]!, requires: [{ ...values[1]!.requires[0]!, version: "99" }] }],
    values => [values[0]!, { ...values[1]!, requires: [{ ...values[1]!.requires[0]!, methods: ["missing"] }] }],
    values => [values[0]!, { ...values[1]!, requiredCapabilities: [{ providerId: "sdk:transport", port: "gateway-transport", capability: "missing" }] }],
    values => [values[0]!, { ...values[1]!, safetyCapabilities: [{ providerId: "sdk:transport", port: "gateway-transport", capability: "missing" }] }],
    values => [values[0]!, { ...values[1]!, optionalCapabilities: [{ providerId: "missing", port: "missing", capability: "optional", defaultBehavior: "" }] }],
    values => [{ ...values[0]!, requires: [{ providerId: values[1]!.instanceId, port: "query", version: "1", methods: [] }] }, values[1]!],
    values => values.map(value => ({ ...value, state: [{ ...value.state[0]!, entity: "shared", field: "same", kind: "authority" }] })),
    values => values.map(value => ({ ...value, moduleId: "same", instancePolicy: "single" })),
  ];
  for (const mutate of cases) {
    const invalid = mutate(structuredClone(records) as ModuleAssemblyRecord[]);
    const error = (validate: typeof validateModuleAssembly) => {
      try { validate(invalid); } catch (cause) { return (cause as Error).message; }
      assert.fail("malformed declaration was accepted");
    };
    assert.equal(error(validateSdkModuleAssembly), error(validateModuleAssembly));
  }
});
