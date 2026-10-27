import { InMemorySessionPersistence } from "../persistence/InMemorySessionPersistence.js";
import { attachSessionPersistence } from "../persistence/SessionPersistenceBinding.js";
import { SessionRuntime } from "./SessionRuntime.js";
export class InMemorySessionEventStore extends SessionRuntime {
    provider;
    constructor(options = {}) {
        const provider = new InMemorySessionPersistence();
        super(options);
        this.provider = provider;
        attachSessionPersistence(this, provider);
    }
    get entries() {
        return this.includeRestoredEntries(this.provider.entries);
    }
    async read() {
        await this.flush();
        const history = await this.provider.load();
        return { ...history, entries: this.includeRestoredEntries(history.entries) };
    }
}
