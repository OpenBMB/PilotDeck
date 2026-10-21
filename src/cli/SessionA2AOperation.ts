import type { A2AClientAdapter, CallInput, Credentials, FrozenBinding, FirstSendRequest, FirstSendOutcome,
  RemoteTarget, TaskConfirmation, QueryOutcome, CancelTaskConfirmation, CancelTaskOutcome,
  FollowupRequest, FollowupConfirmation, FollowupOutcome, CardSnapshot } from "../adapters/a2a/A2AClientAdapter.js";
import { admitA2ACall, appendA2AObservation, type A2ACancelTargetSource, type A2AFollowupTargetSource,
  type A2ATerminalConsumer, type A2AObservationSource } from "../session/events/A2AObservation.js";
import type { AgentTranscriptWriter } from "../session/transcript/TranscriptWriter.js";
import type { A2AFiniteInput, A2AFiniteOutcome } from "../agent/sub/SubagentProvider.js";
import type { OneShotSubagentPort } from "../agent/sub/OneShotSubagentPort.js";
import type { PilotConfigSnapshot } from "../pilot/config/types.js";
import { logCaughtError } from "../composition/catchLogging.js";

export type A2AHostSelection = Readonly<{
  bindingId: string; endpoint: string; cardUrl: string; protocolVersion: "1.0"; protocolBinding: "JSONRPC";
  credentials: Credentials; operations: readonly SessionA2AOperation["action"][];
}>;
export type A2AHostGeneration = Readonly<{ generationId: string; generation: number; selection: A2AHostSelection }>;
export type A2AHostSelectionFactory = (input: Readonly<{
  projectRoot: string; snapshot: PilotConfigSnapshot; generationId: string; generation: number;
}>) => A2AHostSelection | undefined;
export type SessionA2AOperation = CallInput & Readonly<{ consumer: A2ATerminalConsumer }> & (
  | Readonly<{ action: "send"; request: FirstSendRequest }>
  | Readonly<{ action: "query"; target: RemoteTarget; previousConfirmation?: TaskConfirmation; historyLength?: number }>
  | Readonly<{ action: "cancel"; target: RemoteTarget; targetSource: A2ACancelTargetSource; previousConfirmation?: CancelTaskConfirmation }>
  | Readonly<{ action: "followup"; target: RemoteTarget; targetSource: A2AFollowupTargetSource;
    request: FollowupRequest; previousConfirmation?: FollowupConfirmation }>
);
export type SessionA2AOperationOutcome =
  | Readonly<{ action: "send"; remote: FirstSendOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: "query"; remote: QueryOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: "cancel"; remote: CancelTaskOutcome; finite: A2AFiniteOutcome }>
  | Readonly<{ action: "followup"; remote: FollowupOutcome; finite: A2AFiniteOutcome }>;

/** Checks discovery against the fixed host profile; the Factory owns IO disposal and publication. */
export async function verifySessionA2AActivation(input: Readonly<{
  client: Pick<A2AClientAdapter, "readCard">; binding: FrozenBinding;
  operations: A2AHostSelection["operations"]; call: CallInput;
}>): Promise<CardSnapshot> {
  const binding = structuredClone(input.binding);
  const requiresText = input.operations.some(action => action === "send" || action === "followup");
  const outcome = await input.client.readCard(input.call);
  if (outcome.localRelease.kind !== "released") {
    throw new Error("A2A activation IO release is unknown", { cause: outcome.localRelease.cause });
  }
  if (outcome.result.kind !== "available") {
    throw new Error("A2A activation card is unavailable", { cause: outcome.result.failure });
  }
  const snapshot = outcome.result.snapshot;
  const keys = ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"] as const;
  if (keys.some(key => outcome.binding[key] !== binding[key] || snapshot.binding[key] !== binding[key])) {
    throw new Error("A2A activation card binding mismatch");
  }
  const card = snapshot.card;
  const modes = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
  if (!modes(card.defaultInputModes) || !modes(card.defaultOutputModes) || !Array.isArray(card.skills)) {
    throw new Error("A2A activation card modes are invalid");
  }
  const profiles = card.skills.length ? card.skills : [{}];
  let textCompatible = false;
  for (const skill of profiles) {
    if (!skill || typeof skill !== "object" || Array.isArray(skill)) throw new Error("A2A activation skill is invalid");
    const { inputModes, outputModes } = skill as Record<string, unknown>;
    if (inputModes !== undefined && !modes(inputModes) || outputModes !== undefined && !modes(outputModes)) {
      throw new Error("A2A activation skill modes are invalid");
    }
    const effectiveInput = Array.isArray(inputModes) && inputModes.length ? inputModes : card.defaultInputModes;
    const effectiveOutput = Array.isArray(outputModes) && outputModes.length ? outputModes : card.defaultOutputModes;
    textCompatible ||= effectiveInput.includes("text/plain") && effectiveOutput.includes("text/plain");
  }
  if (requiresText && !textCompatible) throw new Error("A2A activation requires text/plain input and output");
  return snapshot;
}

/** Pure operation composition. The original Factory owns admission and lifetime. */
export async function executeSessionA2AOperation(input: Readonly<{
  client: A2AClientAdapter; binding: FrozenBinding; writer: AgentTranscriptWriter;
  finite: Pick<OneShotSubagentPort, "consumeA2AObservation">; operation: SessionA2AOperation;
}>): Promise<SessionA2AOperationOutcome> {
  const { client, binding, writer, finite, operation } = input;
  const consume = (localRelease: A2AFiniteInput["localRelease"], observationPersistence: A2AFiniteInput["observationPersistence"]) =>
    finite.consumeA2AObservation({ writer, binding, consumer: operation.consumer, localRelease, observationPersistence });
  if (operation.action === "query") {
    const admitted = await admitA2ACall(writer, { call: operation.call, target: operation.target,
      request: { method: "GetTask", params: { id: operation.target.remote.taskId, historyLength: operation.historyLength ?? 0 } } });
    const remote = await client.query(operation);
    let observationPersistence: A2AFiniteInput["observationPersistence"];
    try {
      const observed = await appendA2AObservation(writer, { admission: admitted.fact, call: operation.call, observation: remote.observation });
      observationPersistence = { kind: "confirmed", source: { action: "query", admission: admitted.fact, observation: observed.fact } };
    } catch (cause) {
      logCaughtError("a2a.host.query.observation_unconfirmed", cause, "warn", operation.call);
      observationPersistence = { kind: "unknown", reason: "append_unconfirmed" };
    }
    return Object.freeze({ action: "query", remote, finite: await consume(remote.localRelease, observationPersistence) });
  }
  const run = async <Outcome extends FirstSendOutcome | CancelTaskOutcome | FollowupOutcome>(
    action: A2AObservationSource["action"], prepared: { admission: { fact: A2AObservationSource["admission"] }; execute: () => Promise<Outcome> },
  ) => {
    const remote = await prepared.execute();
    const observationPersistence: A2AFiniteInput["observationPersistence"] = remote.observationPersistence.kind === "confirmed"
      ? { kind: "confirmed", source: { action, admission: prepared.admission.fact, observation: remote.observationPersistence.fact } }
      : { kind: "unknown", reason: "append_unconfirmed" };
    return { remote, finite: await consume(remote.localRelease, observationPersistence) };
  };
  switch (operation.action) {
    case "send": return Object.freeze({ action: "send", ...await run("send", await client.prepareFirstSend({ ...operation, writer })) });
    case "cancel": return Object.freeze({ action: "cancel", ...await run("cancel", await client.prepareCancelTask({ ...operation, writer })) });
    case "followup": return Object.freeze({ action: "followup", ...await run("followup", await client.prepareFollowup({ ...operation, writer })) });
  }
}
