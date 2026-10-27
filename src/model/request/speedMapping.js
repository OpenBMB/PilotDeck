/** Normalize the shared 0..1 preference to the provider's discrete tiers. */
export function mapSpeedToOpenAIServiceTier(speed) {
    if (speed >= 0.5)
        return "priority";
    return undefined;
}
export function mapSpeedToAnthropicSpeed(speed) {
    if (speed >= 0.5)
        return "fast";
    return undefined;
}
export function hasSpeedMapping(mapping, expected) {
    return mapping === expected;
}
