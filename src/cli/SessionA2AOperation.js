import { admitA2ACall, appendA2AObservation } from "../session/events/A2AObservation.js";
import { logCaughtError } from "../composition/catchLogging.js";
/** Checks discovery against the fixed host profile; the Factory owns IO disposal and publication. */
export async function verifySessionA2AActivation(input) {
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
    const keys = ["bindingId", "generation", "projectKey", "sessionId", "endpoint", "cardUrl", "protocolVersion", "protocolBinding"];
    if (keys.some(key => outcome.binding[key] !== binding[key] || snapshot.binding[key] !== binding[key])) {
        throw new Error("A2A activation card binding mismatch");
    }
    const card = snapshot.card;
    const modes = (value) => Array.isArray(value) && value.every(item => typeof item === "string");
    if (!modes(card.defaultInputModes) || !modes(card.defaultOutputModes) || !Array.isArray(card.skills)) {
        throw new Error("A2A activation card modes are invalid");
    }
    const profiles = card.skills.length ? card.skills : [{}];
    let textCompatible = false;
    for (const skill of profiles) {
        if (!skill || typeof skill !== "object" || Array.isArray(skill))
            throw new Error("A2A activation skill is invalid");
        const { inputModes, outputModes } = skill;
        if (inputModes !== undefined && !modes(inputModes) || outputModes !== undefined && !modes(outputModes)) {
            throw new Error("A2A activation skill modes are invalid");
        }
        const effectiveInput = Array.isArray(inputModes) && inputModes.length ? inputModes : card.defaultInputModes;
        const effectiveOutput = Array.isArray(outputModes) && outputModes.length ? outputModes : card.defaultOutputModes;
        textCompatible ||= effectiveInput.includes("text/plain") && effectiveOutput.includes("text/plain");
    }
    if (requiresText && !textCompatible)
        throw new Error("A2A activation requires text/plain input and output");
    return snapshot;
}
/** Pure operation composition. The original Factory owns admission and lifetime. */
export async function executeSessionA2AOperation(input) {
    const { client, binding, writer, finite, operation } = input;
    const consume = (localRelease, observationPersistence) => finite.consumeA2AObservation({ writer, binding, consumer: operation.consumer, localRelease, observationPersistence });
    if (operation.action === "query") {
        const admitted = await admitA2ACall(writer, { call: operation.call, target: operation.target,
            request: { method: "GetTask", params: { id: operation.target.remote.taskId, historyLength: operation.historyLength ?? 0 } } });
        const remote = await client.query(operation);
        let observationPersistence;
        try {
            const observed = await appendA2AObservation(writer, { admission: admitted.fact, call: operation.call, observation: remote.observation });
            observationPersistence = { kind: "confirmed", source: { action: "query", admission: admitted.fact, observation: observed.fact } };
        }
        catch (cause) {
            logCaughtError("a2a.host.query.observation_unconfirmed", cause, "warn", operation.call);
            observationPersistence = { kind: "unknown", reason: "append_unconfirmed" };
        }
        return Object.freeze({ action: "query", remote, finite: await consume(remote.localRelease, observationPersistence) });
    }
    const run = async (action, prepared) => {
        const remote = await prepared.execute();
        const observationPersistence = remote.observationPersistence.kind === "confirmed"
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
