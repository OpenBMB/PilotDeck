/** A composition-level selection, not a second interaction state machine. */
export const INTERACTION_PROFILE_NAMES = ["interactive", "headless", "disabled"];
export const DEFAULT_INTERACTION_PROFILE_NAME = "interactive";
export function isInteractionProfileName(value) {
    return value === "interactive" || value === "headless" || value === "disabled";
}
const PROFILES = Object.freeze({
    interactive: Object.freeze({
        name: "interactive",
        policyMode: "interactive",
        canPrompt: true,
        questionProvider: "gateway",
        permissionProvider: "gateway",
    }),
    headless: Object.freeze({
        name: "headless",
        policyMode: "headless",
        // A deterministic question answerer is available. Permission asks still
        // fail closed because they do not have a human approval answerer.
        canPrompt: true,
        questionProvider: "deterministic",
        permissionProvider: "fail_closed",
    }),
    disabled: Object.freeze({
        name: "disabled",
        policyMode: "disabled",
        canPrompt: false,
        questionProvider: "disabled",
        permissionProvider: "fail_closed",
    }),
});
/** Resolve the profile selected by application composition. */
export function resolveInteractionProfile(profile) {
    return PROFILES[profile ?? DEFAULT_INTERACTION_PROFILE_NAME];
}
