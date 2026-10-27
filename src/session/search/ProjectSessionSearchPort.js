import { createProjectSessionDataPlane } from "../storage/ProjectSessionDataPlane.js";
export { ProjectSessionSearchUnavailableError } from "../storage/ProjectSessionDataPlane.js";
/** Raised when an explicitly selected backend cannot provide text search. */
/**
 * @deprecated Resolve ProjectSessionDataPlane once in application composition.
 *
 * Select the search capability contributed by the application's durable
 * backend. Search is read-only and never owns SessionRuntime or retention.
 */
export function createProjectSessionSearchPort(options = {}) {
    return createProjectSessionDataPlane(options).search;
}
