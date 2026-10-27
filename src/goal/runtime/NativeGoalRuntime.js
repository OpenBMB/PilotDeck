import { requireSessionProjectionValue } from "../../session/projection/SessionProjection.js";
import { GoalConflictError } from "../protocol/errors.js";
import { GOAL_PROJECTION_NAME } from "../projection/GoalProjection.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
export class NativeGoalRuntime {
    options;
    moduleAssembly;
    handle;
    mutationTail = Promise.resolve();
    constructor(options) {
        this.options = options;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "GoalPort", implementation: this, scope: { kind: "session", id: options.sessionId }, methods: ["forSession"],
            dependencies: [{ port: "AgentTranscriptWriter", value: options.transcript, methods: ["recordSessionEvent"] }, { port: "SessionProjectionDriver", value: options.projections, methods: ["snapshot"] }],
            state: [{ entity: "goal", field: "snapshot", kind: "projection", source: "goal_changed", revision: "goal revision", persistenceOwner: "shared session transcript" }], entities: ["goal"],
            lifecycle: { activate: "constructor", ready: "session projection already bound", stopAccepting: "session owner closes tool admission", drain: "mutationTail awaited by admitted mutations", dispose: "no owned resources; transcript borrowed", rollback: "no resource acquired" } });
        this.handle = {
            getSnapshot: () => this.snapshot(),
            create: (objective, createOptions) => this.enqueue(() => this.create(objective, createOptions)),
            update: (update) => this.enqueue(() => this.update(update)),
        };
    }
    forSession(sessionId) {
        if (sessionId !== this.options.sessionId) {
            throw new Error(`Goal runtime belongs to ${this.options.sessionId}, not ${sessionId}.`);
        }
        return this.handle;
    }
    snapshot() {
        return requireSessionProjectionValue(this.options.projections.snapshot([GOAL_PROJECTION_NAME]), GOAL_PROJECTION_NAME);
    }
    async create(objective, createOptions = {}) {
        const current = this.snapshot();
        if (current.goal)
            throw new GoalConflictError("A goal already exists; update or clear it before creating another.", undefined, current.revision);
        const normalizedObjective = objective.trim();
        if (!normalizedObjective)
            throw new Error("Goal objective must not be empty.");
        const maxGoalRounds = createOptions.maxGoalRounds;
        if (maxGoalRounds !== undefined && (!Number.isSafeInteger(maxGoalRounds) || maxGoalRounds < 1)) {
            throw new Error("maxGoalRounds must be a positive integer.");
        }
        const revision = current.revision + 1;
        const goal = {
            id: createOptions.id?.trim() || `goal-${this.options.uuid?.() ?? revision}`,
            revision,
            objective: normalizedObjective,
            phase: "active",
            ...(maxGoalRounds !== undefined ? { maxGoalRounds } : {}),
        };
        await this.append(goal, createOptions.turnId ?? "goal");
        return goal;
    }
    async update(update) {
        const current = this.snapshot();
        if (update.expectedRevision !== undefined && update.expectedRevision !== current.revision) {
            throw new GoalConflictError(`Goal revision conflict: expected ${update.expectedRevision}, current is ${current.revision}.`, update.expectedRevision, current.revision);
        }
        if (!current.goal) {
            if (update.action === "clear")
                return null;
            throw new Error("No goal exists for this session.");
        }
        if (update.action === "clear") {
            await this.append(null, update.turnId);
            return null;
        }
        const action = update.action ?? "edit";
        const objective = update.objective?.trim() || current.goal.objective;
        if (!objective)
            throw new Error("Goal objective must not be empty.");
        const phase = action === "pause" ? "paused"
            : action === "resume" ? "active"
                : action === "complete" ? "complete"
                    : action === "block" ? "blocked"
                        : current.goal.phase;
        const maxGoalRounds = update.maxGoalRounds ?? current.goal.maxGoalRounds;
        if (maxGoalRounds !== undefined && (!Number.isSafeInteger(maxGoalRounds) || maxGoalRounds < 1)) {
            throw new Error("maxGoalRounds must be a positive integer.");
        }
        const goal = {
            ...current.goal,
            revision: current.revision + 1,
            objective,
            phase,
            ...(phase === "blocked" && update.blockedReason?.trim() ? { blockedReason: update.blockedReason.trim() } : {}),
            ...(phase !== "blocked" ? {} : current.goal.blockedReason && !update.blockedReason ? { blockedReason: current.goal.blockedReason } : {}),
            ...(maxGoalRounds !== undefined ? { maxGoalRounds } : {}),
        };
        if (phase !== "blocked")
            delete goal.blockedReason;
        await this.append(goal, update.turnId);
        return goal;
    }
    async append(goal, turnId) {
        const previous = this.snapshot();
        const revision = previous.revision + 1;
        await this.options.transcript.recordSessionEvent(this.options.sessionId, turnId, {
            type: "goal_changed",
            goal,
            revision,
        });
        (RuntimeObservation.current() ?? this.options.observation)?.child({ sessionId: this.options.sessionId, turnId }).record("mutation", "goal.changed", {
            entityChange: { entity: { type: "goal", id: goal?.id ?? previous.goal?.id ?? this.options.sessionId, owner: "session.goal", scope: "session" },
                action: goal?.phase ?? "cleared", phase: "confirmed", beforeRevision: previous.revision, afterRevision: revision },
        });
    }
    enqueue(operation) {
        const run = this.mutationTail.then(operation, operation);
        this.mutationTail = run.then(() => undefined, (error) => {
            logCaughtError("src/goal/runtime/NativeGoalRuntime.ts:116 mutationTail rejection", error, { sessionId: this.options.sessionId });
            return undefined;
        });
        return run;
    }
}
export function createNativeGoalRuntime(options) {
    return new NativeGoalRuntime(options);
}
