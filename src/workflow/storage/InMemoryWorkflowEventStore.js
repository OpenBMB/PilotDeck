export class InMemoryWorkflowEventStore {
    events = new Map();
    async create(event) {
        if (this.events.has(event.runId)) {
            throw new Error(`Workflow run ${event.runId} already exists.`);
        }
        const committed = { ...structuredClone(event), sequence: 1 };
        this.events.set(event.runId, [committed]);
        return structuredClone(committed);
    }
    async append(event) {
        const existing = this.events.get(event.runId);
        if (!existing?.length) {
            throw new Error(`Workflow run ${event.runId} has no durable creation event.`);
        }
        if (existing[0].ownerId !== event.ownerId) {
            throw new Error(`Workflow run ${event.runId} belongs to a different owner.`);
        }
        const committed = { ...structuredClone(event), sequence: existing.at(-1).sequence + 1 };
        existing.push(committed);
        return structuredClone(committed);
    }
    async read(runId) {
        return structuredClone(this.events.get(runId) ?? []);
    }
}
