export function createDeniedNetworkPort() {
    return {
        fetch: async () => { throw new Error("Session network egress denied"); },
    };
}
