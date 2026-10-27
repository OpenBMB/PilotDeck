export function resolveMarketplaceReference(reference) {
    if (reference.source === "git" || reference.source === "zip" || reference.source === "mcpb") {
        return {
            status: "deferred",
            reference,
            reason: `${reference.source} installation is not implemented in the local runtime.`,
        };
    }
    return { status: "resolved", reference };
}
