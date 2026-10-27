import { createProjectSessionCatalog, } from "../catalog/index.js";
import { createProjectSessionTranscriptReader, combineSessionReadSideSnapshots, readSessionReadSideSnapshot, } from "./ProjectSessionTranscriptReader.js";
/**
 * Composes the two existing read-side Definitions from one selected durable
 * backend. It deliberately owns no SessionRuntime, persistence instance,
 * projection driver, search, retention, or write transaction.
 */
export function createProjectSessionReadSideBundle(options = {}) {
    const storageOptions = options.storageProvider ? { storageProvider: options.storageProvider } : {};
    const catalog = options.sessionCatalog ?? createProjectSessionCatalog(storageOptions);
    const transcriptReader = options.sessionTranscriptReader ?? createProjectSessionTranscriptReader(storageOptions);
    const selected = [catalog, transcriptReader, ...(options.storageProvider ? [options.storageProvider] : [])];
    const snapshot = combineSessionReadSideSnapshots([...new Set(selected)].flatMap(value => {
        const supplied = readSessionReadSideSnapshot(value);
        return supplied ? [supplied] : [];
    }));
    return Object.freeze({ catalog, transcriptReader, getModuleAssemblySnapshot: () => snapshot });
}
