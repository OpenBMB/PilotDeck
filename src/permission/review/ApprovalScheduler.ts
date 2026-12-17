import type { ReviewRecord, ReviewScope } from "./ApprovalReviewer.js";

export interface Job<T> {
  envelope: T;
  scope: ReviewScope;
  started: number;
  deadline: AbortSignal;
  cancel: AbortSignal;
  complete: (result: ReviewRecord) => void;
}

// Only callers scheduled concurrently by the agent may share a request.
// Never group mutating calls or wait for another agent turn to fill a batch.
export function scheduleReviews<T>(run: (jobs: Job<T>[]) => Promise<ReviewRecord[]>, timeout: number) {
  const queue: Job<T>[] = [];
  let active = 0;
  let scheduled = false;
  function drain() {
    scheduled = false;
    while (active < 3 && queue.length) {
      const first = queue.shift()!;
      const jobs = [first];
      const key = first.scope.request.batch;
      if (key && first.scope.request.concurrent) {
        for (let i = 0; i < queue.length && jobs.length < 5;) {
          const next = queue[i]!.scope.request;
          if (next.batch === key && next.concurrent) jobs.push(queue.splice(i, 1)[0]!);
          else i++;
        }
      }
      active++;
      void run(jobs).catch(() => [] as ReviewRecord[]).then(records => {
        jobs.forEach((job, i) => job.complete(records[i] ?? { reason: "unavailable", durationMs: Date.now() - job.started }));
        active--;
        drain();
      });
    }
  }
  return (scope: ReviewScope, envelope: T, signal?: AbortSignal) => new Promise<ReviewRecord>(complete => {
    const started = Date.now();
    const cancel = AbortSignal.any([...(scope.signal ? [scope.signal] : []), ...(signal ? [signal] : [])]);
    const deadline = AbortSignal.timeout(timeout);
    const wait = AbortSignal.any([cancel, deadline]);
    const job = { scope, envelope, started, cancel, deadline, complete };
    const expire = () => {
      const i = queue.indexOf(job);
      if (i < 0) return;
      queue.splice(i, 1);
      complete({ reason: cancel.aborted ? "unavailable" : "timeout", durationMs: Date.now() - started });
    };
    queue.push(job);
    if (wait.aborted) return expire();
    wait.addEventListener("abort", expire, { once: true });
    if (!scheduled) {
      scheduled = true;
      setImmediate(drain);
    }
  });
}
