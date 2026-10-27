import { recordSubagentAcceptedInputWithDescriptor } from "../agent/sub/SubagentDescriptorPersistence.js";
import { dirname, relative } from "node:path";
/**
 * Composes AgentLoop's subagent transcript hooks over the existing parent
 * transcript and its selected-storage sidechain factory. It creates no child
 * lifecycle or durable-state owner of its own. The one-shot port owns child
 * teardown; sidechain disposal is idempotent so a provider cannot physically
 * release the selected backend twice.
 */
export class SessionSubagentTranscriptBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    compose() {
        const sidechains = new Map();
        const resolveSidechain = (subagentId, sessionId) => {
            let sidechain = sidechains.get(subagentId);
            if (!sidechain) {
                sidechain = createSidechainWriter(this.options.storage, subagentId, sessionId ?? subagentId, this.options.now, () => {
                    if (sidechains.get(subagentId) === sidechain)
                        sidechains.delete(subagentId);
                });
                sidechains.set(subagentId, sidechain);
            }
            return sidechain;
        };
        return {
            recordSubagentStarted: async (args) => {
                await this.options.storage.transcript.recordSubagentStarted(args.sessionId, args.turnId, {
                    subagentId: args.subagentId,
                    ...(args.toolCallId !== undefined ? { toolCallId: args.toolCallId } : {}),
                    subagentType: args.subagentType,
                    prompt: args.prompt,
                    transcriptRelativePath: args.transcriptRelativePath,
                    ...(args.subagentSessionId ? { subagentSessionId: args.subagentSessionId } : {}),
                });
            },
            recordSubagentCompleted: async (args) => {
                await this.options.storage.transcript.recordSubagentCompleted(args.sessionId, args.turnId, {
                    subagentId: args.subagentId,
                    subagentType: args.subagentType,
                    summary: args.summary,
                    ...(args.usage ? { usage: args.usage } : {}),
                    turns: args.turns,
                    durationMs: args.durationMs,
                    ...(args.errored !== undefined ? { errored: args.errored } : {}),
                });
            },
            subagentTranscriptResolver: resolveSidechain,
        };
    }
}
function createSidechainWriter(storage, subagentId, sessionId, now, onDispose) {
    const childStorage = storage.createSidechainStorage({
        sessionId,
        subagentId,
        now,
    });
    const writer = childStorage.transcript;
    let disposePromise;
    const dispose = () => {
        disposePromise ??= (async () => {
            try {
                await childStorage.dispose();
            }
            finally {
                onDispose();
            }
        })();
        return disposePromise;
    };
    return {
        commitWriter: writer,
        ...(writer.queryCommitEntries ? { queryCommitEntries: writer.queryCommitEntries.bind(writer) } : {}),
        recordSessionEvent: writer.recordSessionEvent.bind(writer),
        recordAcceptedInput: async (sessionId, turnId, messages, metadata) => {
            await recordSubagentAcceptedInputWithDescriptor(writer, sessionId, turnId, messages, metadata);
        },
        recordDurableMessage: async (sessionId, turnId, message) => {
            await writer.recordDurableMessage(sessionId, turnId, message);
        },
        recordTurnResult: writer.recordTurnResult.bind(writer),
        transcriptRelativePath: relative(dirname(storage.transcriptPath), childStorage.transcriptPath),
        dispose,
    };
}
