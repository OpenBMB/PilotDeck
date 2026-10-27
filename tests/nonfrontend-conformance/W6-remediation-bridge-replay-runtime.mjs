import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createNormalizedMessage } from '../../ui/server/pilotdeck-message.js';
import { isVisibleFailureStatusDetail } from '../../src/status/agentStatus.js';

export function loadBridgeReplay() {
  const source = readFileSync('ui/server/pilotdeck-bridge.js', 'utf8');
  const ast = ts.createSourceFile('pilotdeck-bridge.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const functions = [
    'interactionReplayRequestToGatewayEvent', 'clearActiveTurnReplayPolling', 'emitReplayFrames',
    'applyActiveTurnSnapshotReplay', 'scheduleActiveTurnReplayPolling', 'reconnectBridgeInteraction',
    'clearActiveRunIfCurrent', 'setLocalActiveRun', 'isGatewayUnavailableError', 'gatewayEventToFrames',
    'isTerminalParentError', 'normalizeToolDisplayName', 'readOnlyModeToolDenyCode', 'isSearchToolName',
    'normalizeToolErrorCode', 'limitToolResultPreview', 'createSubagentStatusFrames',
    'createSubagentDetailFrames', 'formatSubagentActivityDetail', 'formatSubagentActivityTitle',
    'normalizeSubagentStatus', 'sanitizeMessageId', 'tryParseJson',
  ];
  const constants = [
    'ACTIVE_TURN_REPLAY_POLL_INTERVAL_MS', 'subagentActivityStarts', 'pendingAgentToolCalls',
    'visibleFailureAgentStatusEvents', 'nonTerminalParentErrorCodes', 'MAX_TOOL_RESULT_PREVIEW_CHARS',
  ];
  const declarations = [];
  for (const name of [...constants, ...functions]) {
    const node = ast.statements.find(statement =>
      (ts.isFunctionDeclaration(statement) && statement.name?.text === name)
      || (ts.isVariableStatement(statement) && statement.declarationList.declarations.some(declaration => declaration.name.getText(ast) === name)));
    assert.ok(node, `execute original bridge declaration ${name}`);
    declarations.push(node.getText(ast).replace(/^export /, ''));
  }
  // Only the original replay/projection dependency closure is evaluated. Bridge
  // bootstrap (global proxy, real home, connection cache) is outside this test.
  return vm.runInNewContext(declarations.join('\n') + '\n({ reconnectBridgeInteraction, clearActiveTurnReplayPolling });', {
    process: { env: { PILOTDECK_ACTIVE_TURN_REPLAY_POLL_MS: '10' } },
    setTimeout, clearTimeout, Error, console, createNormalizedMessage, isVisibleFailureStatusDetail,
    logUiServerCatch(_location, error) { throw error; },
    resetGatewayConnection() { assert.fail('unexpected bridge transport failure'); },
  }, { filename: 'original-bridge-replay-closure.js' });
}
