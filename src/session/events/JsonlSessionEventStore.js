import { JsonlSessionPersistence } from "../persistence/JsonlSessionPersistence.js";
import { attachSessionPersistence } from "../persistence/SessionPersistenceBinding.js";
import { SessionRuntime } from "./SessionRuntime.js";
export class JsonlSessionEventStore extends SessionRuntime {
    provider;
    constructor(options) {
        super({
            now: options.now,
            uuid: options.uuid,
            onSubscriberError: options.onSubscriberError,
        });
        this.provider = new JsonlSessionPersistence({ path: options.path });
        attachSessionPersistence(this, this.provider);
    }
    async read() {
        await this.flush();
        const history = await this.provider.load();
        return { ...history, entries: this.includeRestoredEntries(history.entries) };
    }
    async close() {
        try {
            await this.flush();
        }
        finally {
            await this.provider.close();
        }
    }
}
