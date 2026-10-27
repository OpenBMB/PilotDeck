import { findLastCompactBoundaryIndex, projectAgentTranscriptEntries, } from "../projection/AgentTranscriptProjections.js";
export { findLastCompactBoundaryIndex };
export function replayTranscriptEntries(entries) {
    return projectAgentTranscriptEntries(entries);
}
