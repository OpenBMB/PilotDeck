import { NsjailSessionExecutionProvider, } from "./NsjailProvider.js";
export function createNsjailSandboxModule(options) {
    const provider = new NsjailSessionExecutionProvider(options);
    return Object.freeze({
        provider,
        sessionExecutionStorageRoot: options.sessionsRoot,
        dispose: () => provider.dispose(),
    });
}
export { NsjailSessionExecutionProvider, } from "./NsjailProvider.js";
