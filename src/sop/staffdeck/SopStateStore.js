import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { isDeepStrictEqual } from "node:util";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
import { PortableSopRuntimeError, projectRuntimeState } from "./PortableSopRuntimeClient.js";
/** Host-owned, per-session SOP state and definition snapshot store. */
export class SopStateStore {
    root;
    runtime;
    static sessionLocks = new Map();
    constructor(root, runtime) {
        this.root = root;
        this.runtime = runtime;
    }
    async loadOrCreate(sessionId, bundle, defaultSopId) {
        return this.withSessionLock(sessionId, () => this.loadOrCreateUnlocked(sessionId, bundle, defaultSopId));
    }
    async replace(sessionId, bundle, state, expectedRevision) {
        return this.withSessionLock(sessionId, async () => {
            if (expectedRevision !== undefined && (await this.read(sessionId))?.revision !== expectedRevision) {
                throw sopStateError("SOP_REVISION_CONFLICT", "The SOP changed during preparation.");
            }
            return this.replaceUnlocked(sessionId, bundle, state);
        });
    }
    async authority(sessionId, expectedRevision) {
        return this.withSessionLock(sessionId, async () => {
            const current = await this.read(sessionId);
            if (!current)
                throw sopStateError("SOP_AUTHORITY_STATE_MISSING", "No admitted SOP state exists.");
            if (current.revision !== expectedRevision)
                throw sopStateError("SOP_REVISION_CONFLICT", "The SOP authority is stale.");
            if (current.wait || current.state.status !== "active")
                throw sopStateError("SOP_AUTHORITY_STATE_INACTIVE", "The SOP is not executing.");
            const id = current.state.active_skill_id ?? current.state.selected_skill_id;
            const matches = current.bundle.sops.filter(sop => (sop.skill_id ?? sop.id) === id);
            const sop = matches.length === 1 ? matches[0] : undefined;
            if (!sop || typeof sop.version !== "string" || !isRecord(sop.content)
                || typeof current.state.active_step_id !== "string")
                throw sopStateError("SOP_AUTHORITY_PIN_INVALID", "The exact SOP pin is unavailable.");
            return { sopId: id, sopVersion: sop.version,
                nodeId: current.state.active_step_id, content: structuredClone(sop.content) };
        });
    }
    async commitSubmission(sessionId, bundle, state, expectedRevision, turnId, result) {
        return this.withSessionLock(sessionId, async () => {
            const current = await this.readLocal(sessionId);
            const currentRevision = current?.revision ?? 0;
            if (!this.runtime && currentRevision !== expectedRevision) {
                throw sopStateError("SOP_REVISION_CONFLICT", `Expected SOP revision ${expectedRevision}, found ${currentRevision}.`);
            }
            const revision = this.runtime ? Number(state.revision) : currentRevision + 1;
            const now = new Date().toISOString();
            const wait = waitForState(state, current?.wait);
            const next = {
                schemaVersion: 3,
                sessionId,
                bundle: structuredClone(bundle),
                state: structuredClone(state),
                revision,
                ...(wait ? { wait } : {}),
                replyDelivery: {
                    turnId,
                    phase: "pending",
                    result: structuredClone(result),
                    committedAt: now,
                },
                resumeRequests: current?.resumeRequests ?? {},
                updatedAt: now,
            };
            await this.write(next);
            return next;
        });
    }
    async replyDelivery(sessionId) {
        return this.withSessionLock(sessionId, async () => {
            const current = await this.read(sessionId);
            return current?.replyDelivery ? structuredClone(current.replyDelivery) : undefined;
        });
    }
    async markReplyDurable(sessionId, expectedTurnId, deliveredTurnId = expectedTurnId) {
        return this.withSessionLock(sessionId, async () => {
            const current = await this.read(sessionId);
            if (!current?.replyDelivery || current.replyDelivery.turnId !== expectedTurnId) {
                throw sopStateError("SOP_REPLY_DELIVERY_NOT_FOUND", `No StaffDeck SOP reply delivery exists for turn '${expectedTurnId}'.`);
            }
            if (current.replyDelivery.phase === "durable" && expectedTurnId === deliveredTurnId) {
                return structuredClone(current.replyDelivery);
            }
            const replyDelivery = {
                ...current.replyDelivery,
                turnId: deliveredTurnId,
                phase: "durable",
                durableAt: new Date().toISOString(),
            };
            await this.write({
                ...current,
                replyDelivery,
                updatedAt: replyDelivery.durableAt,
            });
            return structuredClone(replyDelivery);
        });
    }
    async clearReplyDelivery(sessionId, turnId) {
        await this.withSessionLock(sessionId, async () => {
            const current = await this.read(sessionId);
            if (!current?.replyDelivery || current.replyDelivery.turnId !== turnId)
                return;
            const { replyDelivery: _replyDelivery, ...next } = current;
            await this.write({ ...next, updatedAt: new Date().toISOString() });
        });
    }
    async status(sessionId) {
        return this.withSessionLock(sessionId, async () => {
            const persisted = await this.read(sessionId);
            return persisted ? toStatusSnapshot(persisted) : undefined;
        });
    }
    /** Return only authority facts owned by the persisted SOP/approval state. */
    async modelContext(sessionId) {
        return this.withSessionLock(sessionId, async () => {
            const persisted = await this.read(sessionId);
            return persisted ? modelContextProjection(persisted) : undefined;
        });
    }
    async resume(input) {
        return this.withSessionLock(input.sessionId, async () => {
            const local = await this.readLocal(input.sessionId);
            if (local?.resumeIntent && !isDeepStrictEqual(local.resumeIntent.input, input)) {
                throw sopStateError("SOP_RESUME_REQUEST_CONFLICT", "An original resume must be recovered before another command is accepted.");
            }
            const current = local?.resumeIntent ? { ...local, ...local.resumeIntent.original } : await this.read(input.sessionId);
            if (!current)
                throw sopStateError("SOP_SESSION_NOT_FOUND", `No StaffDeck SOP state exists for '${input.sessionId}'.`);
            const duplicate = current.resumeRequests[input.requestId];
            if (duplicate) {
                if (input.source === "human") {
                    if (!duplicate.authorization)
                        throw sopStateError("SOP_APPROVAL_LEGACY_RECEIPT", "Old receipt has no authenticated approval facts.");
                    validateAuthority(input.authority, input.sessionId, duplicate.authorization.approval);
                    if (!isDeepStrictEqual(duplicate.authorization.authority, input.authority)
                        || input.expectedRevision !== duplicate.authorization.expectedRevision) {
                        throw sopStateError("SOP_RESUME_REQUEST_CONFLICT", "Approval request belongs to a different subject or original revision.");
                    }
                }
                if (duplicate.message !== input.message
                    || (duplicate.waitId !== undefined && duplicate.waitId !== input.waitId)
                    || (duplicate.source !== undefined && duplicate.source !== input.source)
                    || (duplicate.waitId !== undefined && !isDeepStrictEqual(duplicate.slotUpdates ?? {}, input.slotUpdates ?? {}))) {
                    throw sopStateError("SOP_RESUME_REQUEST_CONFLICT", "This request id already belongs to a different SOP resume payload.");
                }
                return { accepted: true, duplicate: true, sessionId: duplicate.sessionId,
                    requestId: duplicate.requestId, revision: duplicate.revision, message: duplicate.message };
            }
            if (!current.wait)
                throw sopStateError("SOP_NOT_WAITING", "The StaffDeck SOP session is not waiting for a resumable result.");
            if (current.wait.id !== input.waitId)
                throw sopStateError("SOP_WAIT_STALE", "The StaffDeck SOP wait identifier is no longer active.");
            const expectedSource = current.wait.kind === "handoff" ? "human" : "external_task";
            if (input.source !== expectedSource)
                throw sopStateError("SOP_RESUME_SOURCE_INVALID", `This wait requires source '${expectedSource}'.`);
            if (input.expectedRevision !== undefined && input.expectedRevision !== current.revision) {
                throw sopStateError("SOP_REVISION_CONFLICT", `Expected SOP revision ${input.expectedRevision}, found ${current.revision}.`);
            }
            let authorization;
            if (current.wait.kind === "handoff") {
                const approval = pinnedApproval(current);
                validateAuthority(input.authority, input.sessionId, approval);
                if (input.expectedRevision === undefined)
                    throw sopStateError("SOP_REVISION_REQUIRED", "Approval requires the original revision.");
                authorization = { authority: structuredClone(input.authority), approval, expectedRevision: input.expectedRevision };
            }
            if (this.runtime && !current.resumeIntent)
                await this.write({ ...current,
                    resumeIntent: { input: structuredClone(input), original: { bundle: current.bundle, state: current.state,
                            wait: current.wait, revision: current.revision } } });
            let remote;
            try {
                remote = this.runtime ? await this.runtime.resume({ protocolVersion: "3.0",
                    sessionId: input.sessionId, requestId: input.requestId, operationId: `sop.resume:${input.requestId}`,
                    turnId: input.requestId, expectedRevision: current.revision, waitId: input.waitId,
                    slotUpdates: input.slotUpdates, response: { source: input.source, message: input.message } }) : undefined;
            }
            catch (error) {
                const status = error instanceof PortableSopRuntimeError ? error.details?.httpStatus : undefined;
                if (typeof status === "number" && status >= 400 && status < 500 && status !== 408) {
                    // A definite rejection allows a corrected command; uncertain delivery must replay the original.
                    await this.write({ ...current, resumeIntent: undefined });
                }
                throw error;
            }
            const revision = remote ? remote.state.revision : current.revision + 1;
            const result = {
                accepted: true,
                duplicate: false,
                sessionId: input.sessionId,
                requestId: input.requestId,
                revision,
                message: input.message,
            };
            await this.write({
                ...current,
                resumeIntent: undefined,
                state: {
                    ...current.state,
                    status: "active",
                    awaiting_input_json: null,
                    slots_json: {
                        ...(isRecord(current.state.slots_json) ? current.state.slots_json : {}),
                        ...(input.slotUpdates ?? {}),
                    },
                    ...(remote ? projectRuntimeState(remote.state) : {}),
                },
                revision,
                wait: undefined,
                resumeRequests: { ...current.resumeRequests, [input.requestId]: {
                        ...result, waitId: input.waitId, source: input.source, slotUpdates: input.slotUpdates ?? {},
                        ...(authorization ? { authorization } : {}),
                    } },
                updatedAt: new Date().toISOString(),
            });
            return result;
        });
    }
    async recordSuccessfulTools(sessionId, bundle, defaultSopId, toolNames, receipts = []) {
        return this.withSessionLock(sessionId, async () => {
            const current = await this.loadOrCreateUnlocked(sessionId, bundle, defaultSopId);
            const existing = Array.isArray(current.state.successful_tool_names)
                ? current.state.successful_tool_names.filter((name) => typeof name === "string" && name.length > 0)
                : [];
            const successful = [...new Set([...existing, ...toolNames.filter((name) => name.length > 0)])];
            return this.replaceUnlocked(sessionId, current.bundle, {
                ...current.state,
                successful_tool_names: successful,
                capability_receipts: [...(Array.isArray(current.state.capability_receipts) ? current.state.capability_receipts : []), ...receipts],
            });
        });
    }
    async loadOrCreateUnlocked(sessionId, bundle, defaultSopId) {
        const existing = await this.read(sessionId);
        if (existing)
            return existing;
        const created = {
            schemaVersion: 3,
            sessionId,
            bundle: structuredClone(bundle),
            state: {
                version: 1,
                selected_skill_id: defaultSopId,
                slots_json: {},
                skill_stack_json: [],
                successful_tool_names: [],
            },
            revision: this.runtime ? 0 : 1,
            resumeRequests: {},
            updatedAt: new Date().toISOString(),
        };
        await this.write(created);
        return created;
    }
    async replaceUnlocked(sessionId, bundle, state) {
        const current = await this.read(sessionId);
        const revision = this.runtime ? Number(state.revision ?? current?.revision ?? 0) : (current?.revision ?? 0) + 1;
        if (this.runtime && current && current.state.active_step_id === state.active_step_id
            && current.state.status === "active" && current.revision === revision) {
            state = { ...state, successful_tool_names: state.successful_tool_names?.length ? state.successful_tool_names : current.state.successful_tool_names,
                capability_receipts: state.capability_receipts ?? current.state.capability_receipts };
        }
        const wait = waitForState(state, current?.wait);
        const next = {
            schemaVersion: 3,
            sessionId,
            bundle: structuredClone(bundle),
            state: structuredClone(state),
            revision,
            ...(wait ? { wait } : {}),
            ...(current?.replyDelivery ? { replyDelivery: current.replyDelivery } : {}),
            resumeRequests: current?.resumeRequests ?? {},
            updatedAt: new Date().toISOString(),
        };
        await this.write(next);
        return next;
    }
    async withSessionLock(sessionId, operation) {
        const lockKey = `${this.root}\u0000${sessionId}`;
        const previous = SopStateStore.sessionLocks.get(lockKey) ?? Promise.resolve();
        let release;
        const gate = new Promise((resolve) => { release = resolve; });
        const tail = previous.catch((error) => {
            logLoopCatch("sop-state:lock-previous", error, "debug", { sessionId });
            return undefined;
        }).then(() => gate);
        SopStateStore.sessionLocks.set(lockKey, tail);
        await previous.catch((error) => {
            logLoopCatch("sop-state:lock-wait", error, "debug", { sessionId });
            return undefined;
        });
        try {
            return await operation();
        }
        finally {
            release?.();
            if (SopStateStore.sessionLocks.get(lockKey) === tail)
                SopStateStore.sessionLocks.delete(lockKey);
        }
    }
    async read(sessionId) {
        const local = await this.readLocal(sessionId);
        if (!this.runtime)
            return local;
        let snapshot;
        try {
            snapshot = await this.runtime.session(sessionId);
        }
        catch (error) {
            if (error instanceof PortableSopRuntimeError && error.code === "SESSION_NOT_FOUND" && !local?.state.session_id)
                return local;
            throw error;
        }
        const state = projectRuntimeState(snapshot.state);
        if (local && local.revision === snapshot.state.revision && local.state.active_step_id === state.active_step_id && local.state.status === "active") {
            state.successful_tool_names = local.state.successful_tool_names;
            state.capability_receipts = local.state.capability_receipts;
        }
        const definition = snapshot.definition;
        const next = { schemaVersion: 3, sessionId,
            bundle: { ...(local?.bundle ?? {}), sops: [{ id: state.active_skill_id ?? state.selected_skill_id ?? snapshot.state.sop_id,
                        version: snapshot.state.sop_version, name: String(definition.name ?? snapshot.state.sop_id), content: definition.content }] },
            state, revision: snapshot.state.revision, wait: waitForState(state, local?.wait),
            replyDelivery: local?.replyDelivery, resumeRequests: local?.resumeRequests ?? {}, updatedAt: new Date().toISOString() };
        if (local?.resumeIntent)
            next.resumeIntent = local.resumeIntent;
        await this.write(next);
        return next;
    }
    async readLocal(sessionId) {
        const path = this.pathFor(sessionId);
        let content;
        try {
            content = await readFile(path, "utf8");
        }
        catch (error) {
            if (isErrno(error, "ENOENT")) {
                logLoopCatch("sop-state:read-missing", error, "debug", { sessionId });
                return undefined;
            }
            logLoopCatch("sop-state:read", error, "warn", { sessionId });
            throw new Error(`Failed to read StaffDeck SOP state for '${sessionId}': ${messageOf(error)}`);
        }
        let parsed;
        try {
            parsed = JSON.parse(content);
        }
        catch (error) {
            logLoopCatch("sop-state:parse", error, "warn", { sessionId });
            throw new Error(`StaffDeck SOP state for '${sessionId}' is invalid JSON: ${messageOf(error)}`);
        }
        if (!isPersistedState(parsed) || parsed.sessionId !== sessionId) {
            logLoopCatch("sop-state:schema", new Error("invalid persisted SOP schema"), "warn", { sessionId });
            throw new Error(`StaffDeck SOP state for '${sessionId}' has an invalid schema.`);
        }
        return migratePersistedState(parsed);
    }
    async write(value) {
        await mkdir(this.root, { recursive: true });
        const target = this.pathFor(value.sessionId);
        const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
        try {
            await writeFile(temporary, `${JSON.stringify(value)}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
            await rename(temporary, target);
            RuntimeObservation.current()?.child({ sessionId: value.sessionId }).record("mutation", "sop.state.persisted", { entityChange: {
                    entity: { type: "sop.session", id: value.sessionId, owner: "sop-state-store", scope: "session" },
                    action: value.state.status ?? "initialized", phase: value.resumeIntent ? "result_unknown" : "confirmed", afterRevision: value.revision,
                } });
        }
        catch (error) {
            logLoopCatch("sop-state:write", error, "error", { sessionId: value.sessionId });
            throw new Error(`Failed to persist StaffDeck SOP state for '${value.sessionId}': ${messageOf(error)}`);
        }
    }
    pathFor(sessionId) {
        // Transcript filenames intentionally coalesce punctuation for readability.
        // SOP snapshots need a one-to-one session key to avoid cross-session state.
        return join(this.root, `${Buffer.from(sessionId, "utf8").toString("base64url")}.json`);
    }
}
function isPersistedState(value) {
    if (!isRecord(value) || ![1, 2, 3].includes(value.schemaVersion) || typeof value.sessionId !== "string")
        return false;
    return isRecord(value.bundle) && Array.isArray(value.bundle.sops) && isRecord(value.state);
}
function migratePersistedState(value) {
    const revision = typeof value.revision === "number" && Number.isInteger(value.revision) && value.revision >= 0
        ? value.revision
        : 1;
    return {
        schemaVersion: 3,
        sessionId: value.sessionId,
        bundle: value.bundle,
        state: value.state,
        revision,
        ...(isWait(value.wait) ? { wait: value.wait } : {}),
        ...(isReplyDelivery(value.replyDelivery) ? { replyDelivery: value.replyDelivery } : {}),
        resumeRequests: isRecord(value.resumeRequests)
            ? Object.fromEntries(Object.entries(value.resumeRequests).filter((entry) => isResumeResult(entry[1])))
            : {},
        ...(isRecord(value.resumeIntent) ? { resumeIntent: value.resumeIntent } : {}),
        updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : new Date(0).toISOString(),
    };
}
function persistedStateShape(value) {
    return value;
}
function waitForState(state, existing) {
    const status = state.status;
    const kind = status === "handoff" ? "handoff" : status === "waiting_external_task" ? "external_task" : undefined;
    if (!kind)
        return undefined;
    const awaiting = isRecord(state.awaiting_input_json) ? state.awaiting_input_json : {};
    if (existing?.kind === kind && existing.skillId === state.active_skill_id
        && existing.stepId === state.active_step_id && (typeof awaiting.wait_id !== "string" || existing.id === awaiting.wait_id))
        return existing;
    return {
        id: randomUUID(),
        kind,
        ...(typeof state.active_skill_id === "string" ? { skillId: state.active_skill_id } : {}),
        ...(typeof state.active_step_id === "string" ? { stepId: state.active_step_id } : {}),
        createdAt: new Date().toISOString(),
        ...(typeof awaiting.wait_id === "string" ? { id: awaiting.wait_id } : {}),
    };
}
function toStatusSnapshot(value) {
    let projection = {};
    if (value.wait?.kind === "handoff") {
        try {
            projection = { approval: pinnedApproval(value) };
        }
        catch (error) {
            logLoopCatch("sop-state:approval-status", error, "debug", { sessionId: value.sessionId });
            const failure = error;
            projection = { approvalError: { code: failure.code, message: failure.message } };
        }
    }
    return {
        sessionId: value.sessionId,
        revision: value.revision,
        state: structuredClone(value.state),
        ...(value.wait ? { wait: structuredClone(value.wait) } : {}),
        ...projection,
    };
}
function modelContextProjection(value) {
    const sopId = typeof value.state.active_skill_id === "string"
        ? value.state.active_skill_id
        : typeof value.state.selected_skill_id === "string" ? value.state.selected_skill_id : undefined;
    let assigneeUserId;
    if (value.wait?.kind === "handoff") {
        try {
            assigneeUserId = pinnedApproval(value).assigneeUserId;
        }
        catch (error) {
            logLoopCatch("sop-state:approval-projection", error, "debug", { sessionId: value.sessionId });
            /* status exposes the validation error */
        }
    }
    if (!assigneeUserId) {
        const receipts = Object.values(value.resumeRequests).reverse();
        for (const receipt of receipts) {
            const candidate = receipt.authorization?.approval.assigneeUserId;
            if (candidate) {
                assigneeUserId = candidate;
                break;
            }
        }
    }
    return {
        ...(sopId ? { sopId } : {}),
        ...(typeof value.state.active_step_id === "string" ? { stepId: value.state.active_step_id } : {}),
        ...(assigneeUserId ? { assigneeUserId } : {}),
    };
}
function pinnedApproval(value) {
    const wait = value.wait;
    if (!wait || wait.kind !== "handoff" || wait.skillId !== value.state.active_skill_id || wait.stepId !== value.state.active_step_id) {
        throw sopStateError("SOP_APPROVAL_PIN_INVALID", "Wait does not match the pinned active node.");
    }
    const matches = value.bundle.sops.filter(sop => sop.skill_id === wait.skillId || sop.id === wait.skillId);
    if (matches.length !== 1)
        throw sopStateError("SOP_APPROVAL_PIN_INVALID", "Pinned SOP is missing or ambiguous.");
    const sop = matches[0];
    const content = isRecord(sop.content) ? sop.content : sop;
    const nodes = Array.isArray(content.nodes) ? content.nodes.filter(isRecord).filter(node => node.node_id === wait.stepId) : [];
    if (nodes.length !== 1 || typeof sop.version !== "string" || !sop.version) {
        throw sopStateError("SOP_APPROVAL_PIN_INVALID", "Pinned version or node is missing or ambiguous.");
    }
    const assignee = nodes[0].assignee_user_id;
    if (typeof assignee !== "string" || !assignee.trim()) {
        throw sopStateError("SOP_APPROVAL_ASSIGNEE_REQUIRED", "Unassigned handoff requires its original owner policy; no default approver is inferred.");
    }
    return { waitId: wait.id, revision: value.revision, skillId: wait.skillId, version: sop.version, nodeId: wait.stepId, assigneeUserId: assignee };
}
function validateAuthority(authority, sessionId, approval) {
    if (!authority || authority.sessionId !== sessionId || !authority.tenantId
        || authority.subject.tenantId !== authority.tenantId || authority.subject.source !== "web"
        || authority.subject.disabled || !authority.subject.userId
        || !["admin", "member"].includes(authority.subject.role)) {
        throw sopStateError("SOP_APPROVAL_AUTH_REQUIRED", "Authenticated native subject and original session access are required.");
    }
    // Preserve SD handoff policy: admins may reply; members must be the assignee.
    if (authority.hostAdapter === "pilotdeck") {
        if (authority.tenantId !== "pilotdeck" || approval.assigneeUserId !== "pilotdeck:owner") {
            throw sopStateError("SOP_APPROVAL_FORBIDDEN", "This node is not assigned to the PilotDeck owner.");
        }
        return;
    }
    if (authority.subject.role !== "admin" && authority.subject.userId !== approval.assigneeUserId) {
        throw sopStateError("SOP_APPROVAL_FORBIDDEN", "Handoff is not assigned to this member.");
    }
}
function isWait(value) {
    return isRecord(value) && typeof value.id === "string"
        && (value.kind === "handoff" || value.kind === "external_task")
        && typeof value.createdAt === "string";
}
function isResumeResult(value) {
    return isRecord(value) && value.accepted === true && typeof value.sessionId === "string"
        && typeof value.requestId === "string" && typeof value.revision === "number" && typeof value.message === "string";
}
function isReplyDelivery(value) {
    return isRecord(value)
        && typeof value.turnId === "string"
        && (value.phase === "pending" || value.phase === "durable")
        && isRecord(value.result)
        && typeof value.result.status === "string"
        && typeof value.result.replyFragment === "string"
        && isRecord(value.result.slotUpdates)
        && Array.isArray(value.result.events)
        && typeof value.committedAt === "string"
        && (value.durableAt === undefined || typeof value.durableAt === "string");
}
function sopStateError(code, message) {
    return Object.assign(new Error(message), { code });
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isErrno(error, code) {
    return isRecord(error) && error.code === code;
}
function messageOf(error) {
    return error instanceof Error ? error.message : String(error);
}
