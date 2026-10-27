/**
 * Minimal single-producer-multi-(or single-)consumer FIFO queue with an
 * async iterator surface. Used by `InProcessGateway.submitTurn` to fan-in
 * events from two sources:
 *   1. The agent session's event stream (mapped through `mapAgentEvent`).
 *   2. The elicitation channel's downstream emits (B1).
 *
 * Closing the queue terminates the iterator; pending `dequeue()` resolves
 * to `{ done: true }`. Pushing after close is a no-op.
 */
export class AsyncQueue {
    buffer = [];
    waiters = [];
    closed = false;
    error;
    enqueue(value) {
        if (this.closed)
            return;
        if (this.waiters.length > 0) {
            this.waiters.shift().resolve({ value, done: false });
            return;
        }
        this.buffer.push(value);
    }
    close() {
        if (this.closed)
            return;
        this.closed = true;
        while (this.waiters.length > 0) {
            this.waiters.shift().resolve({ value: undefined, done: true });
        }
    }
    fail(error) {
        this.error = error;
        this.close();
    }
    [Symbol.asyncIterator]() {
        return {
            next: () => {
                if (this.error) {
                    const err = this.error;
                    this.error = undefined;
                    return Promise.reject(err);
                }
                if (this.buffer.length > 0) {
                    return Promise.resolve({ value: this.buffer.shift(), done: false });
                }
                if (this.closed) {
                    return Promise.resolve({ value: undefined, done: true });
                }
                return new Promise((resolve) => {
                    this.waiters.push({ resolve });
                });
            },
        };
    }
}
