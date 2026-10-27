import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resumeAgentSession } from '../../src/session/resume/resumeAgentSession.ts';
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from '../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';

const [inputPath, outputPath] = process.argv.slice(2);
const { config, sessionId, projectStorage } = JSON.parse(readFileSync(inputPath, 'utf8'));
const observations = [], fallback = [];
const registry = new ToolRegistry();
const forbid = name => () => { fallback.push(name); throw new Error('Unexpected resumed fallback ' + name); };
const profile = resolveAgentLoopDeploymentProfile({ cwd: config.cwd,
  env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio',
    PILOTDECK_AGENT_LOOP_SIDECAR_PATH: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND: undefined,
    PILOTDECK_AGENT_LOOP_FACTORY: undefined, PILOTDECK_TELEMETRY_DISABLED: '1' } });
let resumed, selected;
try {
  resumed = await resumeAgentSession({ sessionId, config, projectStorage, collectFileArtifacts: false,
    requireExisting: { sessionId, projectRoot: projectStorage.projectRoot, workspaceCwd: config.cwd },
    agentLoopFactory: createAgentLoopDeploymentFactory(profile, { transportObserver: { observe(row) { observations.push(row); } } }),
    dependencies: { router: {}, tools: { registry }, context: { prepareForModel: forbid('context') },
      ports: { model: { prepare: forbid('model.prepare'), stream: forbid('model.stream') },
        tools: { list: () => [], executeAll: forbid('tools') } } },
    onSelectedPortAssembly(records) { selected = records; } });
  assert.ok(resumed.session.snapshot().messages.some(message => message.content.some(block =>
    block.type === 'tool_result' && block.toolCallId === 'selected-native-identity')));
  const beforeMessages = structuredClone(resumed.session.snapshot().messages);
  const events = [];
  for await (const event of resumed.handle.submit({ type: 'text', text: 'selected-native-followup' },
    { turnId: 'selected-native-followup-turn', execution: { runId: 'selected-native-followup-run',
      operationId: 'selected-native-followup-operation' }, maxTurns: 2 })) events.push(event);
  assert.equal(events.filter(event => event.type === 'turn_completed' && event.result.type === 'success').length, 1, JSON.stringify(events));
  assert.deepEqual(fallback, []);
  assert.ok(observations.some(row => row.type === 'handshake_completed'));
  await resumed.handle.dispose();
  assert.equal(resumed.handle.state, 'disposed');
  writeFileSync(outputPath, JSON.stringify({ pid: process.pid, beforeMessages, observations,
    selected: selected.map(row => ({ moduleId: row.moduleId, instanceId: row.instanceId })),
    diagnostics: resumed.diagnostics, handleState: resumed.handle.state,
    events: events.map(event => ({ type: event.type, resultType: event.result?.type })), fallbackCalls: 0 }, null, 2) + '\n');
} finally {
  try { await resumed?.handle.dispose(); } finally { registry.dispose(); }
}
