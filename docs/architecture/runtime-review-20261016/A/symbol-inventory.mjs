// Rebuild the line index only. This script never assigns review or acceptance status.
import fs from "node:fs";
import ts from "/Users/a1/Desktop/claw/openbmb/PilotDeck/node_modules/typescript/lib/typescript.js";

export const files = [
  "src/agent/session/AgentSession.ts",
  "src/agent/session/AgentTurnInbox.ts",
  "src/agent/session/AgentSessionState.ts",
  "src/agent/session/createAgentSession.ts",
  "src/agent/session/AgentSessionRuntimeBundle.ts",
  "src/agent/session/AgentSessionScopeBundle.ts",
  "src/agent/session/AgentSessionEventRecorder.ts",
  "src/agent/session/ManualCompactionController.ts",
  "src/agent/modules/context/durableContextRuntime.ts",
  "src/agent/turn/TurnInputProcessor.ts",
  "src/agent/turn/InputAdmission.ts",
  "src/agent/protocol/input.ts",
  "src/agent/turn/TurnRunner.ts",
  "src/agent/turn/HostTurnUnitRuntime.ts",
  "src/agent/turn/TurnEnvironment.ts",
  "src/agent/turn/permissionOverrides.ts",
  "src/agent/runtime/context/CommitReceipt.ts",
  "src/session/transcript/TranscriptWriter.ts",
  "src/session/transcript/InMemoryTranscriptWriter.ts",
  "src/session/transcript/JsonlTranscriptWriter.ts",
  "src/session/transcript/TranscriptReader.ts",
  "src/session/transcript/TranscriptReplay.ts",
  "src/session/transcript/TranscriptChain.ts",
  "src/session/transcript/TranscriptEntry.ts",
  "src/session/transcript/CompactSnapshot.ts",
  "src/session/events/SessionRuntime.ts",
  "src/session/events/SessionEventStore.ts",
  "src/session/events/InMemorySessionEventStore.ts",
  "src/session/events/JsonlSessionEventStore.ts",
  "src/session/events/SessionEventLogValidation.ts",
  "src/session/events/SessionDomainValidation.ts",
  "src/session/persistence/SessionPersistence.ts",
  "src/session/persistence/InMemorySessionPersistence.ts",
  "src/session/persistence/JsonlSessionPersistence.ts",
  "src/session/persistence/SessionPersistenceBinding.ts",
  "src/session/projection/AgentTranscriptProjections.ts",
  "src/session/projection/SessionProjectionDriver.ts",
  "src/session/projection/SessionProjectionRegistry.ts",
  "src/session/projection/SessionProjectionCheckpointCodec.ts",
  "src/session/projection/SessionProjection.ts",
  "src/session/projection/BuiltinSessionProjections.ts",
  "src/session/projection/checkpoint/SessionProjectionCheckpointStore.ts",
  "src/session/projection/checkpoint/SessionProjectionCheckpointBinding.ts",
  "src/session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.ts",
  "src/session/projection/checkpoint/InMemorySessionProjectionCheckpointStore.ts",
  "src/session/storage/ProjectSessionStorage.ts",
  "src/session/storage/ProjectSessionStorageProvider.ts",
  "src/session/storage/ProjectSessionDataPlane.ts",
  "src/session/storage/ProjectSessionWriteCoordinator.ts",
  "src/session/storage/SessionList.ts",
  "src/session/storage/SessionLiteReader.ts",
  "src/session/catalog/SessionCatalogPort.ts",
  "src/session/catalog/ProjectSessionCatalog.ts",
  "src/session/catalog/NodeSessionCatalog.ts",
  "src/session/fork/ProjectSessionForkPort.ts",
  "src/session/fork/NodeProjectSessionForkPort.ts",
  "src/session/replacement/ProjectSessionReplacementPort.ts",
  "src/session/replacement/NodeProjectSessionReplacementPort.ts",
  "src/session/search/SessionSearchPort.ts",
  "src/session/search/ProjectSessionSearchPort.ts",
  "src/session/search/ChatSearchArgs.ts",
  "src/session/search/searchChatHistory.ts",
  "src/session/search/formatChatHistorySearch.ts",
  "src/session/search/NodeSessionSearchPort.ts",
  "src/session/history/SessionTranscriptReaderPort.ts",
  "src/session/history/ProjectSessionReadSideBundle.ts",
  "src/session/history/ProjectSessionTranscriptReader.ts",
  "src/session/resume/resumeAgentSession.ts",
  "src/session/metadata/SessionMetadataStore.ts",
  "src/session/title/SessionTitlePort.ts",
  "src/session/title/SessionTitleGenerator.ts",
  "src/session/prompt/PromptSuggestionGenerator.ts",
  "src/session/artifacts/FileArtifactCollector.ts",
  "src/session/artifacts/FileArtifact.ts",
  "src/session/artifacts/ToolResultArtifactStorage.ts",
  "src/session/artifacts/index.ts",
  "src/agent/turn/TurnSteerDelivery.ts",
  "src/agent/session/SteerMailbox.ts",
  "src/agent/runtime/context/loopContext.ts",
  "src/agent/loop/CommitLedger.ts",
  "src/agent/loop/tools/applyToolResultMessages.ts",
  "src/agent/loop/tools/toolExecution.ts",
  "src/agent/scope/AgentHandle.ts",
  "src/gateway/client/GatewayManualCompactionCoordinator.ts",
  "src/gateway/client/GatewayTurnEventCoordinator.ts",
  "src/gateway/storage/AsyncTranscriptStorageAdapter.ts",
];

const startIndex = Number(process.argv[2] ?? 0);
const endIndex = Number(process.argv[3] ?? files.length);
const output = [];
for (const file of files.slice(startIndex, endIndex)) {
  const body = fs.readFileSync(file, "utf8");
  const source = ts.createSourceFile(file, body, ts.ScriptTarget.Latest, true);
  const symbols = [];
  const line = position => source.getLineAndCharacterOfPosition(position).line + 1;
  function add(node, label) {
    symbols.push({ start: line(node.getStart(source)), end: line(node.end), label, kind: ts.SyntaxKind[node.kind] });
  }
  function visit(node) {
    if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isMethodDeclaration(node)
      || ts.isConstructorDeclaration(node) || ts.isGetAccessor(node) || ts.isSetAccessor(node)
      || ts.isPropertyDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) {
      add(node, node.name?.getText(source) ?? ts.SyntaxKind[node.kind]);
    } else if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      add(node, `closure:${node.parent.name?.getText(source) ?? ts.SyntaxKind[node.parent.kind]}`);
    } else if (ts.isVariableStatement(node)) {
      add(node, node.declarationList.declarations.map(value => value.name.getText(source)).join(","));
    }
    if (ts.isTryStatement(node) && node.finallyBlock) add(node.finallyBlock, "finally");
    if (ts.isCatchClause(node)) add(node, "catch");
    ts.forEachChild(node, visit);
  }
  visit(source);
  output.push({ file, lines: body.split("\n").length - 1, symbols });
}
process.stdout.write(JSON.stringify(output));
