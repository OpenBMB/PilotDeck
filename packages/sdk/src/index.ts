export * from "./types.js";
export * from "./transport.js";
export * from "./session-store.js";
export * from "./compat.js";
export * from "./entities.js";
export * from "./execution-entities.js";
export * from "./terminal-dialog.js";
export * from "./browser-dialog.js";
export * from "./browser-dom-dialog.js";
export * from "./manual-dialog-renderer.js";
export {
  createQuery,
  createWarmQuery,
  createPilotDeckClient,
  listSessions,
  getSessionMessages,
  getSessionInfo,
  exportSessionTranscript,
  restoreSessionTranscript,
  prepareLastTurnReplacement,
  renameSession,
  tagSession,
  forkSession,
  queryForkOperation,
  resolveSettings,
  updateSettings,
  defineTool,
  createPilotDeckMcpServer,
  createSdkMcpServer,
  deleteSession,
  getSubagentMessages,
  listSubagents,
} from "./client.js";

import { createQuery } from "./client.js";
import type { PilotDeckOptions, PilotDeckQuery, PilotDeckUserMessage } from "./types.js";

/** Claude Agent SDK-like façade. */
export function query(params: { prompt: string | AsyncIterable<PilotDeckUserMessage>; options?: PilotDeckOptions }): PilotDeckQuery {
  return createQuery(params.prompt, params.options ?? {});
}

export { defineTool as tool } from "./client.js";
export { createA2AClient, A2ARequestError } from "./a2a.js";
export type { PilotDeckA2AClient, A2AJson, A2APart, A2AMessage, A2ATask, A2ATaskState,
  A2ATaskStatus, A2AArtifact, A2ASendRequest, A2ASendResult, A2AStreamEvent, A2AAgentCard, A2ACallOptions } from "./a2a.js";

import { createWarmQuery } from "./client.js";

export async function startup(params?: { options?: PilotDeckOptions; initializeTimeoutMs?: number }) {
  const options = { ...(params?.options ?? {}) };
  if (params?.initializeTimeoutMs !== undefined) options.loadTimeoutMs = params.initializeTimeoutMs;
  return createWarmQuery(options);
}
