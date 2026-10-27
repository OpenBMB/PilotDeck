export class SequentialToolScheduler {
    runtime;
    constructor(runtime) {
        this.runtime = runtime;
    }
    async executeAll(calls, context) {
        const results = [];
        for (const call of calls) {
            results.push(await this.runtime.execute(call, context));
        }
        return results;
    }
}
