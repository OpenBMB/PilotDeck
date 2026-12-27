/**
 * FIFO event queue for local and WebSocket Gateway streams. Normal completion
 * drains buffered events. A transport failure discards stale events and rejects
 * parked readers, or the next read when nobody is waiting.
 */
export class AsyncQueue<T> implements AsyncIterable<T> {
  private readonly buffer: T[] = [];
  private readonly waiters: Array<{
    resolve: (result: IteratorResult<T>) => void;
    reject: (error: Error) => void;
  }> = [];
  private closed = false;
  private error?: Error;

  constructor(private readonly cancel?: () => Promise<void>, private readonly settled?: () => void) {}

  enqueue(value: T): void {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) waiter.resolve({ done: false, value });
    else this.buffer.push(value);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.settled?.();
    for (const waiter of this.waiters.splice(0)) {
      waiter.resolve({ done: true, value: undefined });
    }
  }

  fail(error: Error): void {
    if (this.closed) return;
    this.buffer.length = 0;
    if (!this.waiters.length) this.error = error;
    for (const waiter of this.waiters.splice(0)) waiter.reject(error);
    this.close();
  }

  [Symbol.asyncIterator](): AsyncIterator<T> {
    return {
      next: () => this.next(),
      return: async () => {
        const active = !this.closed;
        this.buffer.length = 0;
        this.error = undefined;
        this.close();
        if (active) await this.cancel?.();
        return { done: true, value: undefined };
      },
    };
  }

  private next(): Promise<IteratorResult<T>> {
    if (this.error) {
      const error = this.error;
      this.error = undefined;
      return Promise.reject(error);
    }
    if (this.buffer.length > 0) return Promise.resolve({ done: false, value: this.buffer.shift()! });
    if (this.closed) return Promise.resolve({ done: true, value: undefined });
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }
}
