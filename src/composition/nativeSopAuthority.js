import { logCaughtError } from "./catchLogging.js";
import { authorityError } from "./sopCapabilityAuthority.js";
/** Read original host authority; transport identity alone is insufficient. */
export function createNativeSopAuthorityReader(options) {
    return async (input, principal) => {
        if (!input || Object.keys(input).some(key => !["sessionKey", "projectKey", "expectedRevision", "requestId", "admissionCredentialId"].includes(key))
            || ![input.sessionKey, input.projectKey, input.requestId, input.admissionCredentialId].every(v => typeof v === "string" && v.trim())
            || !Number.isInteger(input.expectedRevision) || input.expectedRevision < 1)
            throw authorityError("SOP_AUTHORITY_INPUT_INVALID");
        if (options.readOwner() !== principal.pilotDeckUserId
            || (await options.listProjects()).filter(key => key === input.projectKey).length !== 1
            || !(await options.listSessions(input.projectKey)).some(s => s.sessionId === input.sessionKey))
            throw authorityError("SOP_AUTHORITY_SESSION_DENIED");
        const admission = await options.sessionAdmission(input.projectKey, input.sessionKey);
        if (!admission || admission.projectKey !== input.projectKey || admission.pilotDeckUserId !== principal.pilotDeckUserId
            || admission.tenantId !== principal.tenantId || admission.actorUserId !== principal.actorUserId
            || admission.agentId !== principal.agentId || admission.credentialId !== input.admissionCredentialId)
            throw authorityError("SOP_AUTHORITY_ADMISSION_MISMATCH");
        const { admissionCredentialId: _credential, ...context } = input;
        try {
            return { ...context, admission, ...await options.readState(context) };
        }
        catch (error) {
            let code;
            try {
                code = error?.code;
            }
            catch {
                logCaughtError("sop.authority.readState", error, "warn", { sessionId: input.sessionKey, requestId: input.requestId });
                throw error;
            }
            logCaughtError("sop.authority.readState", error, () => code === "SOP_REVISION_CONFLICT" || code === "SOP_AUTHORITY_STATE_INACTIVE" ? "debug" : "warn", { sessionId: input.sessionKey, requestId: input.requestId });
            // These owner-read refusals are expected public outcomes, not upstream failures.
            if (code === "SOP_REVISION_CONFLICT" || code === "SOP_AUTHORITY_STATE_INACTIVE")
                throw authorityError(code);
            throw error;
        }
    };
}
