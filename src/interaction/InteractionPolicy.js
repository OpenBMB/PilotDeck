/**
 * Default profile policy. It never waits when the profile explicitly disables
 * interaction or when no answerer/sink exists. Headless profiles are allowed
 * to ask only when a deterministic answerer has been composed.
 */
export function createDefaultInteractionPolicy() {
    return {
        decide(input) {
            const fallback = input.kind === "question" ? "cancel" : "deny";
            if (input.mode === "disabled") {
                return { outcome: fallback, reason: "Interaction is disabled for this profile." };
            }
            if (input.canPrompt === false) {
                return { outcome: fallback, reason: "Prompts are disabled for this session." };
            }
            if (!input.hasAnswerer) {
                return { outcome: fallback, reason: "No interaction answerer is available." };
            }
            return { outcome: "ask", reason: "Interaction is admitted by the active profile." };
        },
    };
}
