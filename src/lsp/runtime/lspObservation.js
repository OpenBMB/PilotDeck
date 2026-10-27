import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
/** A compatible active turn owns delivery; captured scope remains the fallback boundary. */
export function lspQueryObservation(captured, operationId) {
    const current = RuntimeObservation.current();
    const compatible = !captured || !current || ["projectId", "workspaceId", "actorId"]
        .every(key => captured.correlation[key] === current.correlation[key]);
    const session = captured?.correlation.sessionId;
    const sameSession = session === undefined || session === "$project" || session === current?.correlation.sessionId;
    const root = current && compatible && sameSession ? current : captured;
    return root?.child({ operationId, parentOperationId: root.correlation.operationId });
}
