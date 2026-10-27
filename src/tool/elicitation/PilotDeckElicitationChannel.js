import { logCatch } from "../catchLogging.js";
export function createElicitationChannelFromAnswerer(answerer, options = {}) {
    let state = "active";
    const pending = new Set();
    const controllers = new Set();
    let disposal;
    return {
        askUser: (request) => {
            if (state !== "active") {
                return Promise.reject(new Error(`Elicitation channel is ${state}.`));
            }
            if (request.signal?.aborted) {
                return Promise.resolve({ type: "cancelled", reason: "elicitation_request_aborted" });
            }
            const decision = options.policy?.decide({
                kind: "question",
                mode: options.policyMode ?? "headless",
                hasAnswerer: true,
                canPrompt: options.canPrompt,
            });
            if (decision && decision.outcome !== "ask") {
                return Promise.resolve({ type: "cancelled", reason: decision.reason });
            }
            const controller = new AbortController();
            const abort = () => controller.abort(request.signal?.reason);
            request.signal?.addEventListener("abort", abort, { once: true });
            controllers.add(controller);
            const result = Promise.resolve().then(() => {
                if (controller.signal.aborted)
                    return { type: "cancelled", reason: "elicitation_request_aborted" };
                return answerer.answer({ ...request, signal: controller.signal });
            }).then(answer => controller.signal.aborted
                ? { type: "cancelled", reason: "elicitation_request_aborted" } : answer);
            pending.add(result);
            const cleanup = () => {
                pending.delete(result);
                controllers.delete(controller);
                request.signal?.removeEventListener("abort", abort);
            };
            void result.then(cleanup, (error) => {
                logCatch("warn", "tool.elicitation.settleAnswer", error);
                cleanup();
            });
            return result;
        },
        dispose: (reason = "elicitation_channel_disposed") => {
            if (disposal)
                return disposal;
            state = "draining";
            for (const controller of controllers)
                controller.abort(new Error(reason));
            disposal = Promise.allSettled([...pending]).then(() => { state = "disposed"; });
            return disposal;
        },
    };
}
/**
 * Test/in-memory channel: pre-canned answers keyed by question text.
 * Throws if a question is asked that does not have an answer registered.
 */
export class InMemoryElicitationChannel {
    answers;
    cancelOnAsk;
    constructor(answers = {}, options = {}) {
        this.answers = new Map(Object.entries(answers));
        this.cancelOnAsk = options.cancelOnAsk ?? false;
    }
    async askUser(request) {
        if (this.cancelOnAsk) {
            return { type: "cancelled", reason: "in-memory cancel" };
        }
        const answers = {};
        for (const q of request.questions) {
            if (!this.answers.has(q.question)) {
                throw new Error(`InMemoryElicitationChannel: no canned answer for "${q.question}"`);
            }
            answers[q.question] = this.answers.get(q.question);
        }
        return { type: "answered", answers };
    }
}
