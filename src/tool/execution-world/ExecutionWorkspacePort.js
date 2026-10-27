/**
 * Temporary execution workspace seam used by code-runtime consumers.
 *
 * This is intentionally separate from {@link FsPort}: a workspace created
 * here is private to one execution and its owner is responsible for cleanup.
 * The port does not execute processes, expose the user's workspace, or own
 * the Python/RPC protocol.
 */
export {};
