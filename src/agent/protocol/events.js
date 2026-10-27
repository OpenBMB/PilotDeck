export function createAgentEventBuffer() {
    const buffer = [];
    return {
        emitter: (event) => buffer.push(event),
        drain: () => buffer.splice(0),
    };
}
