export class InMemorySessionPersistence {
    storedEntries = [];
    get entries() {
        return structuredClone(this.storedEntries);
    }
    async append(entry) {
        this.storedEntries.push(JSON.parse(JSON.stringify(entry)));
    }
    async load() {
        return { entries: this.entries, diagnostics: [] };
    }
    flush() {
        return Promise.resolve();
    }
}
