import { WorkflowControl } from "./WorkflowControl.js";
import { WorkflowRun } from "./WorkflowRun.js";
/** Compose exactly one caller-owned run; no registry or ambient state is added. */
export async function composeWorkflow(options) {
    const run = await WorkflowRun.create(options);
    const handle = {
        getSnapshot: () => run.getSnapshot(),
        start: () => run.start(),
        pause: () => run.pause(),
        resume: () => run.start(),
        cancel: () => run.cancel(),
        dispose: () => run.dispose(),
    };
    return { run: handle, control: new WorkflowControl(handle) };
}
