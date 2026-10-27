import { createProjectSessionDataPlane } from "../storage/ProjectSessionDataPlane.js";
export { ProjectSessionForkUnavailableError } from "../storage/ProjectSessionDataPlane.js";
/** Raised instead of falling back to JSONL for a selected backend. */
/** @deprecated Resolve ProjectSessionDataPlane once in application composition. */
export function createProjectSessionForkPort(options = {}) {
    return createProjectSessionDataPlane(options).fork;
}
