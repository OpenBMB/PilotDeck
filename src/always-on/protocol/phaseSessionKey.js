export function deriveDiscoverySessionKey(projectKey, runId) {
    return `always-on/discovery:project=${projectKey}:run=${runId}`;
}
export function deriveWorkspaceSessionKey(projectKey, runId) {
    return `always-on/workspace:project=${projectKey}:run=${runId}`;
}
export function deriveExecutionSessionKey(projectKey, runId) {
    return `always-on/execute:project=${projectKey}:run=${runId}`;
}
export function deriveReportSessionKey(projectKey, runId) {
    return `always-on/report:project=${projectKey}:run=${runId}`;
}
export function deriveApplySessionKey(projectKey, runId) {
    return `always-on/apply:project=${projectKey}:run=${runId}`;
}
