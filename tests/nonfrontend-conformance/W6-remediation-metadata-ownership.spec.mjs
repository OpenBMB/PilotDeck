import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cases = [
  {
    module: 'module-http',
    files: [
      ['src/composition/runtimePorts.ts', ['MODULE_DOMAIN_IDS', 'retainSelectedPortAssembly', 'scope: selection.scope']],
      ['src/composition/portAssembly.ts', ['validatePortAssembly', 'instancePolicy']],
      ['tests/nonfrontend-conformance/W1-selected-port-assembly.spec.ts', ['selected records own immutable scope', 'readSelectedPortAssembly']],
    ],
  },
  {
    module: 'gateway',
    files: [
      ['src/gateway/SessionRouter.ts', ['export class SessionRouter', 'sessions = new Map']],
      ['src/gateway/protocol/types.ts', ['GatewayChannelKey', 'GatewayEvent']],
      ['src/gateway/client/GatewayWsClient.ts', ['export class GatewayWsClient', 'stream(method']],
    ],
  },
  {
    module: 'acp',
    files: [
      ['src/adapters/acp/AcpGatewayAdapter.ts', ['validatePortAssembly', 'initialize(input', 'prompt(']],
      ['src/adapters/acp/GatewayAcpContentProjector.ts', ['projectGatewayContent', 'projectAcpPrompt']],
    ],
  },
  {
    module: 'a2a',
    files: [
      ['src/adapters/a2a/A2AServer.ts', ['validatePortAssembly', 'sendMessage', 'facts']],
      ['src/adapters/a2a/A2AContentMapper.ts', ['mapA2AMessage', 'canonical']],
    ],
  },
  {
    module: 'channels',
    files: [
      ['src/adapters/channel/protocol/registration.ts', ['moduleId:', 'provides:', 'lifecycle:']],
      ['src/adapters/channel/protocol/ChannelAdapter.ts', ['ChannelAdapter', 'ChannelHandle']],
    ],
  },
  {
    module: 'telemetry',
    files: [
      ['src/telemetry/TelemetryObserverRegistry.ts', ['validatePortAssembly', 'replace(', 'unregister(']],
      ['src/telemetry/sender.ts', ['export class TelemetrySender', 'flush(', 'shutdown(']],
    ],
  },
  {
    module: 'sdk',
    files: [
      ['packages/sdk/src/client.ts', ['PilotDeckError', 'query(', 'memory_wipe']],
      ['packages/sdk/src/transport.ts', ['export class GatewayTransport', 'close(', 'send(']],
    ],
  },
  {
    module: 'public-host',
    files: [
      ['src/composition/publicHostRuntimeAdapter.ts', ['validatePortAssembly', 'createRuntimeHostCapabilityProvider', 'selection.profile.id']],
      ['src/composition/publicHostWire.ts', ['while (next && !next.done)', 'AggregateError']],
    ],
  },
  {
    module: 'cli-host',
    files: [
      ['src/agent/session/AgentSessionRuntimeBundle.ts', ['validateModuleAssembly', 'selectedModuleAssemblyRecords', 'scope: { kind: "session"']],
      ['src/cli/ProjectSessionFactory.ts', ['export class ProjectSessionFactory', 'createSession']],
    ],
  },
  {
    module: 'web-host',
    files: [
      ['ui/server/index.js', ['handlePluginWsProxy', 'startServer']],
      ['ui/server/routes/modules.js', ['independentKnowledgeCall', 'knowledgeRequestOutcome']],
    ],
  },
  {
    module: 'desktop',
    files: [
      ['apps/desktop/src/main.ts', ['managed-exit', 'readiness']],
      ['apps/desktop/src/filePicker.ts', ['assignSelectedFiles', 'createFilePicker']],
    ],
  },
];

for (const entry of cases) {
  test(`W6 metadata ownership source anchors remain current for ${entry.module}`, () => {
    for (const [path, needles] of entry.files) {
      const source = readFileSync(path, 'utf8');
      for (const needle of needles) assert.ok(source.includes(needle), `${entry.module}: ${path} missing ${needle}`);
    }
  });
}
