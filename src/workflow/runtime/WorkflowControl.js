/**
 * Thin caller-facing control projection. It deliberately does not discover
 * runs or own persistence; the caller retains the run handle and EventStore.
 */
export class WorkflowControl {
    run;
    constructor(run) {
        this.run = run;
    }
    start() {
        return this.run.start();
    }
    status() {
        return this.run.getSnapshot();
    }
    pause() {
        return this.run.pause();
    }
    resume() {
        return this.run.resume();
    }
    cancel() {
        return this.run.cancel();
    }
    dispose() {
        return this.run.dispose();
    }
}
