/** Per-run consumption boundaries; the host retains mailbox and commit ownership. */
export function createSteerUnits(iteration, pluginIds) {
    return ["beforeRequest", "beforeComplete"].map(stage => ({
        id: stage === "beforeRequest" ? "host.steer.before-request" : "host.steer.before-complete",
        owner: "host.steer",
        stage,
        before: pluginIds,
        policy: { cancellation: "commit-boundary", failure: "propagate", retry: "internal" },
        async *execute(view, { steer }) {
            const limit = view.input.policy?.maxTurns;
            if (stage === "beforeComplete" && limit && iteration.read() >= limit)
                return {};
            const pending = stage === "beforeRequest"
                ? await steer?.drainSteerMessages?.() ?? []
                : (await steer?.drainOrCloseSteerMailbox?.())?.messages ?? [];
            for (const item of pending) {
                if (steer?.commitSteerMessage) {
                    const committed = await steer.commitSteerMessage(item.itemId, item.message);
                    yield { type: "committedSteer", itemId: item.itemId, ...committed };
                    continue;
                }
                if (!steer?.persistSteerMessage)
                    throw new Error("Steer requires persist_steer capability.");
                const message = await steer.persistSteerMessage(item.itemId, item.message) ?? item.message;
                yield { type: "committedSteer", itemId: item.itemId, message };
            }
            return stage === "beforeComplete" && pending.length
                ? { decision: { type: "retry", reason: "user_steer" } }
                : {};
        },
    }));
}
