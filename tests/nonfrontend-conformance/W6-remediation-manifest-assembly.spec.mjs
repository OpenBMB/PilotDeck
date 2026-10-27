import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const common = [
  ['src/composition/portAssembly.ts', ['validatePortAssembly', 'provides:', 'requires:', 'instancePolicy']],
  ['src/composition/moduleAssembly.ts', ['moduleId', 'implementationId', 'scope', 'lifecycle', 'rollback']],
];
const cases = [
  ['acp', [...common, ['src/adapters/acp/AcpGatewayAdapter.ts', ['validatePortAssembly', 'scope: { kind: "project"', 'methods:', 'lifecycle:', 'rollback:']]]],
  ['a2a', [...common, ['src/adapters/a2a/A2AServer.ts', ['validatePortAssembly', 'scope: { kind: "project"', 'methods:', 'lifecycle:', 'rollback:']]]],
  ['channels', [...common, ['src/adapters/channel/protocol/registration.ts', ['moduleId:', 'implementationId:', 'scope:', 'provides:', 'requires:', 'lifecycle:', 'rollback:']]]],
  ['telemetry', [...common, ['src/telemetry/TelemetryObserverRegistry.ts', ['validatePortAssembly', 'implementationId: name', 'scope: { kind: "process"', 'methods:', 'lifecycle:', 'rollback:']]]],
  ['public-host', [...common, ['src/composition/publicHostRuntimeAdapter.ts', ['validatePortAssembly', 'implementationId: selection.profile.id', 'scope: { kind: "process"', 'methods:', 'lifecycle:', 'rollback:']]]],
];

for (const [module, files] of cases) {
  test(`W6 manifest assembly source anchors remain current for ${module}`, () => {
    for (const [path, needles] of files) {
      const source = readFileSync(path, 'utf8');
      for (const needle of needles) assert.ok(source.includes(needle), `${module}: ${path} missing ${needle}`);
    }
  });
}
