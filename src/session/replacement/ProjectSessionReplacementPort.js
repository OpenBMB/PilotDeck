import { createProjectSessionDataPlane } from "../storage/ProjectSessionDataPlane.js";
export { ProjectSessionReplacementUnavailableError } from "../storage/ProjectSessionDataPlane.js";
/** @deprecated Resolve ProjectSessionDataPlane once in application composition. */
export function createProjectSessionReplacementPort(options = {}) {
    return createProjectSessionDataPlane(options).replacement;
}
