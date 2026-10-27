/**
 * `SubAgentSession` — wraps `AgentLoop.run` for a forked subagent invocation
 * (C2 §6.2). Builds the forked message sequence, scopes the tool registry to
 * `allowedTools`, drops project-instructions / git-status from the system prompt, and
 * collects the final assistant report into a {@link SubagentReport}.
 *
 * The subagent always returns a single text report — even if the model
 * produces extra tool calls, we trust the AgentLoop to drive them to a
 * terminal `assistant_message` whose text we extract.
 */
import { AgentSessionRuntimeBundle, } from "../session/AgentSessionRuntimeBundle.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../modules/transport/AgentLoopDeploymentProfile.js";
import { McpRuntime, createMcpToolDefinitionsFromRuntime } from "../../mcp/index.js";
import { messageContent } from "../../model/protocol/clone.js";
import { buildForkedMessages, } from "./buildForkedMessages.js";
import { buildSubagentRuntimeConfig, createSubagentRuntimeComposition, } from "./SubagentRuntimeComposition.js";
import { createSidecarSubagentProvider, } from "./SubagentProvider.js";
import { snapshotSubagentDescriptor, } from "./SubagentDescriptor.js";
import { SUBAGENT_DESCRIPTOR_METADATA_KEY } from "./SubagentDescriptorPersistence.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
const SUMMARY_FIELDS = ["Scope", "Result", "Key files", "Files changed", "Issues"];
export class SubAgentSession {
    options;
    constructor(options) {
        this.options = options;
    }
    /** @deprecated Compatibility surface retained for legacy parity tests. */
    buildScopedRegistry() {
        const composition = createSubagentRuntimeComposition({
            definition: this.options.definition,
            subagentId: this.options.subagentId,
            parentSessionId: this.options.parentSessionId,
            parentConfig: this.options.parentConfig,
            parentDependencies: this.options.parentDependencies,
        });
        return composition.dependencies.tools.registry;
    }
    /** @deprecated Compatibility surface retained for legacy parity tests. */
    createScopedRuntime() {
        return createSubagentRuntimeComposition({
            definition: this.options.definition,
            subagentId: this.options.subagentId,
            parentSessionId: this.options.parentSessionId,
            parentConfig: this.options.parentConfig,
            parentDependencies: this.options.parentDependencies,
        });
    }
    /** @deprecated Compatibility surface retained for legacy parity tests. */
    buildConfig() {
        return buildSubagentRuntimeConfig({
            definition: this.options.definition,
            subagentId: this.options.subagentId,
            parentConfig: this.options.parentConfig,
        });
    }
    async run() {
        const providers = this.options.parentDependencies.scope?.services.subagentProviders
            ?? this.options.parentDependencies.subagentProviders;
        if (providers) {
            const requested = this.options.parentDependencies.scope?.services.subagentProvider
                ?? this.options.parentDependencies.subagentProvider;
            const named = requested
                ? providers.get(requested.name)
                : providers.list().length === 1
                    ? providers.list()[0]
                    : undefined;
            if (!named) {
                throw new Error("Subagent provider is not uniquely selected in the current scope.");
            }
            const run = await providers.start(named.name, { ...this.options, mode: "one-shot" });
            try {
                return await run.result;
            }
            finally {
                await run.dispose("subagent_session_settled");
            }
        }
        const provider = this.options.parentDependencies.scope?.services.subagentProvider
            ?? this.options.parentDependencies.subagentProvider
            ?? createSidecarSubagentProvider();
        const request = {
            ...this.options,
            mode: "one-shot",
            descriptor: snapshotSubagentDescriptor({
                mode: "one-shot",
                provider: provider.name,
                definitionId: this.options.definition.id,
            }),
        };
        if (provider.start) {
            const run = await provider.start(request);
            try {
                return await run.result;
            }
            finally {
                await run.dispose("subagent_session_settled");
            }
        }
        if (provider.run)
            return provider.run(request);
        throw new Error(`Subagent provider "${provider.name}" does not support one-shot runs.`);
    }
    /**
     * Sidecar provider implementation. Kept public for the provider adapter and
     * intentionally bypasses the optional provider on parent dependencies.
     */
    async runSidecar(descriptor) {
        const startedAt = Date.now();
        const messages = this.buildInitialMessages();
        const scopedRuntime = createSubagentRuntimeComposition({
            definition: this.options.definition,
            subagentId: this.options.subagentId,
            parentSessionId: this.options.parentSessionId,
            parentConfig: this.options.parentConfig,
            parentDependencies: this.options.parentDependencies,
        });
        const subDependencies = scopedRuntime.dependencies;
        const subConfig = scopedRuntime.config;
        const sidechain = this.resolveSidechainTranscript();
        let sidechainRuntime;
        let definitionMcp;
        let loop;
        try {
            definitionMcp = await this.attachDefinitionMcpTools(subDependencies.tools.registry);
            this.options.parentDependencies.subagentComposition?.configureTools?.(this.options.definition, subDependencies.tools.registry);
            const agentLoopFactory = subDependencies.agentLoopFactory ?? createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: process.env, cwd: subConfig.cwd }));
            sidechainRuntime = new AgentSessionRuntimeBundle({
                sessionId: this.options.subagentSessionId,
                config: subConfig,
                dependencies: subDependencies,
                agentLoopFactory,
                ...(sidechain?.recordSessionEvent ? { transcript: createSidechainTranscriptWriter(sidechain) } : {}),
                ownedScope: false,
            }).compose();
            loop = agentLoopFactory({
                config: subConfig,
                sidecarModules: sidechainRuntime.sidecarModules,
                sidecarTransportContext: sidechainRuntime.sidecarTransportContext,
                seedState: this.options.parentFileState ?? {
                    readFileState: this.options.parentReadFileState,
                    writeSnapshots: this.options.parentWriteSnapshots,
                },
            });
            let last;
            const turnId = `${this.options.subagentId}-t0`;
            await sidechainRuntime.eventRecorder.startTurn(this.options.subagentSessionId, turnId);
            if (sidechain) {
                await sidechain.recordAcceptedInput(this.options.subagentSessionId, turnId, messages, {
                    [SUBAGENT_DESCRIPTOR_METADATA_KEY]: descriptor ?? snapshotSubagentDescriptor({
                        mode: "one-shot",
                        provider: "pilotdeck-sidecar",
                        definitionId: this.options.definition.id,
                    }),
                });
            }
            const generator = loop.run({
                turn: {
                    sessionId: this.options.subagentSessionId,
                    turnId,
                    messages
                },
                policy: {
                    maxTurns: this.options.maxTurns
                },
                execution: {
                    ...(this.options.operationDeadline === undefined ? {} : {
                        identity: { runId: `${this.options.subagentSessionId}:${turnId}:run`, operationDeadline: this.options.operationDeadline },
                    }),
                    workspaceId: this.options.workspaceId,
                    storageConfigVersion: this.options.storageConfigVersion,
                    abortSignal: this.options.abortSignal
                },
                host: {
                    invocationLogSink: this.options.invocationLogSink
                }
            });
            while (true) {
                const next = await generator.next();
                if (next.done) {
                    last = next.value;
                    break;
                }
                const event = next.value;
                this.options.onActivity?.(event);
                this.forwardActivity(event);
                if (sidechain &&
                    (event.type === "assistant_message" || event.type === "tool_results_projected")) {
                    await sidechain.recordDurableMessage(this.options.subagentSessionId, turnId, event.message);
                }
            }
            if (!last) {
                throw new Error("SubAgentSession: AgentLoop returned no result");
            }
            await sidechainRuntime?.eventRecorder.completeTurn(last.result);
            if (last.result.type === "aborted") {
                throw new Error(`SubAgentSession: subagent turn aborted (${last.result.stopReason})`);
            }
            if (last.result.type === "error") {
                const details = last.result.errors?.map((error) => error.message).join("; ");
                throw new Error(`SubAgentSession: subagent turn failed (${last.result.stopReason})${details ? `: ${details}` : ""}`);
            }
            const text = extractFinalAssistantText(last.messages);
            const parsed = parseSummary(text);
            return {
                subagentId: this.options.subagentId,
                definitionId: this.options.definition.id,
                markdown: text,
                parsed,
                usage: last.result.usage,
                turns: last.result.turns,
                durationMs: Date.now() - startedAt,
            };
        }
        finally {
            const errors = [];
            try {
                await loop?.dispose?.();
            }
            catch (error) {
                logCaughtError("src/agent/sub/SubAgentSession.ts:272 loop.dispose", error, { sessionId: this.options.subagentSessionId, turnId: `${this.options.subagentId}-t0` });
                errors.push(error);
            }
            try {
                await sidechainRuntime?.dispose();
            }
            catch (error) {
                logCaughtError("src/agent/sub/SubAgentSession.ts:277 sidechainRuntime.dispose", error, { sessionId: this.options.subagentSessionId, turnId: `${this.options.subagentId}-t0` });
                errors.push(error);
            }
            try {
                await definitionMcp?.stop();
            }
            catch (error) {
                logCaughtError("src/agent/sub/SubAgentSession.ts:282 definitionMcp.stop", error, { sessionId: this.options.subagentSessionId });
                errors.push(error);
            }
            try {
                await scopedRuntime.dispose();
            }
            catch (error) {
                logCaughtError("src/agent/sub/SubAgentSession.ts:287 scopedRuntime.dispose", error, { sessionId: this.options.subagentSessionId });
                errors.push(error);
            }
            if (errors.length > 0) {
                throw new AggregateError(errors, "Failed to dispose one-shot subagent runtime.");
            }
        }
    }
    buildInitialMessages() {
        return buildForkedMessages(this.options.directive, this.options.definition.initialPrompt);
    }
    resolveSidechainTranscript() {
        return this.options.sidechainTranscript;
    }
    /** Start only this definition's MCP endpoints and add their native tools. */
    async attachDefinitionMcpTools(registry) {
        const configured = this.options.definition.mcpServers;
        if (!configured || Object.keys(configured).length === 0)
            return undefined;
        const servers = Object.entries(configured).map(([id, config]) => toSubagentMcpServerSpec(id, config));
        const factory = this.options.parentDependencies.subagentComposition?.createMcpRuntime;
        const runtime = factory ? await factory(servers) : new McpRuntime(servers);
        try {
            await runtime.start();
            const allowed = new Set(this.options.definition.allowedTools);
            const denied = new Set(this.options.definition.disallowedTools ?? []);
            const wildcard = allowed.has("*");
            for (const tool of await createMcpToolDefinitionsFromRuntime(runtime)) {
                if ((!wildcard && !allowed.has(tool.name)) || denied.has(tool.name))
                    continue;
                registry.registerOrReplace(tool);
            }
            return runtime;
        }
        catch (error) {
            logCaughtError("SubAgentSession.definitionMcp.startOrAttach", error, { sessionId: this.options.subagentSessionId });
            try {
                await runtime.stop();
            }
            catch (cleanupError) {
                logCaughtError("src/agent/sub/SubAgentSession.ts:322 definitionMcp.stopAfterStartFailure", cleanupError, { sessionId: this.options.subagentSessionId });
            }
            throw error;
        }
    }
    forwardActivity(event) {
        const emit = this.options.parentDependencies.eventEmitter;
        if (!emit)
            return;
        const base = {
            sessionId: this.options.parentSessionId,
            turnId: this.options.parentTurnId,
            subagentId: this.options.subagentId,
            subagentType: this.options.definition.id,
        };
        if (event.type === "model_event") {
            emit({
                type: "subagent_model_event",
                ...base,
                event: event.event,
                timeline: event.timeline,
                blockId: event.blockId,
                streamBoundary: event.streamBoundary,
            });
            return;
        }
        if (event.type === "tool_calls_detected") {
            emit({
                type: "subagent_tool_calls_detected",
                ...base,
                calls: event.calls,
            });
            return;
        }
        if (event.type === "compact_started" || event.type === "compact_completed") {
            emit({ type: "agent_status", ...base, event: `subagent_${event.type}`, timeline: event.timeline,
                detail: { ...event, subagentId: base.subagentId } });
            return;
        }
        if (event.type === "assistant_message") {
            for (const block of event.message.content) {
                if ((block.type === "text" || block.type === "thinking") && block.timeline)
                    emit({
                        type: "agent_status", ...base, event: "subagent_assistant_block", timeline: block.timeline,
                        detail: { subagentId: base.subagentId, kind: block.type, text: block.text, blockId: block.blockId },
                    });
            }
            return;
        }
        if (event.type === "tool_result") {
            emit({
                type: "subagent_tool_result",
                ...base,
                result: event.result,
                timeline: event.timeline,
            });
        }
    }
}
function createSidechainTranscriptWriter(sidechain) {
    const recordSessionEvent = sidechain.recordSessionEvent;
    if (!recordSessionEvent) {
        throw new Error("One-shot durable subagent composition requires recordSessionEvent.");
    }
    if (sidechain.commitWriter)
        return sidechain.commitWriter;
    // A complete transcript writer owns commit attribution and confirmation.
    // Preserve its identity so CommitReceipt's AsyncLocalStorage scope reaches
    // the writer that adds runtimeCommit and acknowledges appended entries.
    if (sidechain.recordTurnResult && sidechain.queryCommitEntries) {
        return sidechain;
    }
    return {
        recordSessionEvent: recordSessionEvent.bind(sidechain),
        recordAcceptedInput: sidechain.recordAcceptedInput.bind(sidechain),
        recordDurableMessage: sidechain.recordDurableMessage.bind(sidechain),
        recordTurnResult: sidechain.recordTurnResult?.bind(sidechain) ?? (() => undefined),
        ...(sidechain.queryCommitEntries
            ? { queryCommitEntries: sidechain.queryCommitEntries.bind(sidechain) }
            : {}),
    };
}
function toSubagentMcpServerSpec(id, config) {
    if (config.type === "stdio") {
        return {
            id,
            transport: "stdio",
            command: config.command,
            ...(config.args?.length ? { args: [...config.args] } : {}),
            ...(config.env ? { env: { ...config.env } } : {}),
            ...(config.cwd ? { cwd: config.cwd } : {}),
            ...(config.timeout !== undefined ? { callTimeoutMs: config.timeout } : {}),
        };
    }
    if (config.type === "sse") {
        return {
            id,
            transport: "sse",
            url: config.url,
            ...(config.headers ? { headers: { ...config.headers } } : {}),
            ...(config.timeout !== undefined ? { callTimeoutMs: config.timeout } : {}),
        };
    }
    return {
        id,
        transport: "streamable_http",
        url: config.url,
        ...(config.headers ? { headers: { ...config.headers } } : {}),
        ...(config.timeout !== undefined ? { callTimeoutMs: config.timeout } : {}),
    };
}
function extractFinalAssistantText(messages) {
    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        if (message.role !== "assistant")
            continue;
        const parts = [];
        for (const block of messageContent(message)) {
            if (block.type === "text")
                parts.push(block.text);
        }
        if (parts.length > 0)
            return parts.join("\n").trim();
    }
    return "";
}
function parseSummary(text) {
    const lines = text.split("\n");
    const summary = {};
    for (const field of SUMMARY_FIELDS) {
        const idx = lines.findIndex((line) => line.startsWith(`${field}:`));
        if (idx === -1)
            return undefined;
        let value = lines[idx].slice(`${field}:`.length).trim();
        for (let j = idx + 1; j < lines.length; j++) {
            const next = lines[j];
            if (SUMMARY_FIELDS.some((f) => next.startsWith(`${f}:`)))
                break;
            value += "\n" + next;
        }
        summary[field] = value.trim();
    }
    return summary;
}
