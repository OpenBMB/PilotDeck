const nonempty = (value) => typeof value === 'string' && value.trim().length > 0;
const failure = (status, code) => Object.assign(new Error(code), { status, code });
export function createPublicApprovalBridge(options) {
    const binding = Object.freeze({ ...options.binding });
    async function access(input, signal) {
        const binding = options.resolveBinding ? await options.resolveBinding(input) : options.binding;
        if (!nonempty(input.sessionKey))
            throw failure(400, 'APPROVAL_INPUT_INVALID');
        if (Object.hasOwn(input, 'authority') || Object.hasOwn(input, 'subject'))
            throw failure(400, 'APPROVAL_AUTHORITY_OVERRIDE');
        const scope = input;
        if ((scope.tenantId !== undefined && scope.tenantId !== binding.tenantId)
            || (scope.agentId !== undefined && scope.agentId !== binding.agentId))
            throw failure(403, 'APPROVAL_SUBJECT_MISMATCH');
        if (![binding.tenantId, binding.agentId, binding.pilotDeckUserId].every(nonempty))
            throw failure(503, 'APPROVAL_BINDING_UNAVAILABLE');
        const authorization = input.approverAuthorization;
        if (typeof authorization !== 'string' || authorization.slice(0, 7).toLowerCase() !== 'bearer ' || !nonempty(authorization.slice(7))) {
            throw failure(401, 'APPROVAL_AUTH_REQUIRED');
        }
        const subject = await options.authenticate({ bearer: authorization.slice(7), signal });
        if (options.hostAdapter === 'pilotdeck' && subject.userId !== binding.pilotDeckUserId)
            throw failure(403, 'APPROVAL_SUBJECT_MISMATCH');
        if (subject.tenantId !== binding.tenantId || subject.source !== 'web' || subject.disabled
            || !nonempty(subject.userId) || !['admin', 'member'].includes(subject.role))
            throw failure(403, 'APPROVAL_SUBJECT_MISMATCH');
        if (!options.resolveSession)
            throw failure(503, 'SOP_APPROVAL_SESSION_MAPPING_UNAVAILABLE');
        const session = await options.resolveSession({ sessionKey: input.sessionKey, projectKey: input.projectKey, binding, subject, signal });
        if (!session || session.sessionKey !== input.sessionKey || session.tenantId !== binding.tenantId
            || session.agentId !== binding.agentId || session.pilotDeckUserId !== binding.pilotDeckUserId
            || (input.projectKey !== undefined && input.projectKey !== session.projectKey)) {
            throw failure(403, 'SOP_APPROVAL_SESSION_FORBIDDEN');
        }
        signal?.throwIfAborted();
        return { session, subject };
    }
    return Object.freeze({ binding, dynamicBinding: Boolean(options.resolveBinding),
        async status(input, signal) {
            const { session, subject } = await access(input, signal);
            const snapshot = await options.status({ sessionKey: session.sessionKey, projectKey: session.projectKey });
            if (snapshot?.sessionId !== undefined && snapshot.sessionId !== session.sessionKey)
                throw failure(502, 'SOP_APPROVAL_SESSION_MISMATCH');
            if (options.hostAdapter === 'pilotdeck' && snapshot?.approval && snapshot.approval.assigneeUserId !== 'pilotdeck:owner')
                throw failure(403, 'SOP_APPROVAL_FORBIDDEN');
            if (snapshot?.approval && subject.role !== 'admin' && snapshot.approval.assigneeUserId !== subject.userId) {
                throw failure(403, 'SOP_APPROVAL_FORBIDDEN');
            }
            return snapshot ?? null;
        },
        async resume(input, signal) {
            if (input.source !== 'human' || !nonempty(input.waitId) || !nonempty(input.requestId) || !nonempty(input.message)
                || !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0)
                throw failure(400, 'APPROVAL_INPUT_INVALID');
            const { session, subject } = await access(input, signal);
            // No pending-status preflight. The original locked store authorizes first use and receipt replay.
            return options.resume({ sessionKey: session.sessionKey, projectKey: session.projectKey,
                source: 'human', requestId: input.requestId, waitId: input.waitId, message: input.message,
                expectedRevision: input.expectedRevision, ...(input.slotUpdates ? { slotUpdates: input.slotUpdates } : {}),
                authority: { ...(options.hostAdapter ? { hostAdapter: options.hostAdapter } : {}), tenantId: session.tenantId, sessionId: session.sessionKey, subject } });
        },
    });
}
