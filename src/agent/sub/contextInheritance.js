/**
 * S5-S8 — partial context inheritance for forked subagents.
 *
 * - **S5**: clone the parent's `readFileState` (file-staleness cache) so the
 *   subagent's read_file freshness checks don't poison the parent.
 * - **S6**: re-use `getUserContext()` / `getSystemContext()` snapshots from
 *   the parent unless explicitly overridden.
 * - **S7**: drop the `<project-instructions>` block when `omitProjectInstructions: true`.
 * - **S8**: drop the `<git-status>` block when `omitGitStatus: true`.
 *
 * In PilotDeck the only "context blocks" we have today are encoded as XML-like
 * sections in the assembled system prompt (`PromptAssembler` output). We
 * implement S7/S8 by post-processing the system prompt string, since that's
 * the simplest cache-stable cut. If/when richer context structures land we'll
 * push the filtering deeper into the assembler.
 */
import { HostToolCheckpoint } from "../modules/checkpoint/hostToolCheckpoint.js";
/** S5 — deep clone the parent's read-file cache. */
export function cloneReadFileState(parent) {
    return new HostToolCheckpoint({ readFileState: parent }).readFileState;
}
/** Deep clone the parent's write snapshot cache. */
export function cloneWriteSnapshots(parent) {
    return new HostToolCheckpoint({ writeSnapshots: parent }).writeSnapshots;
}
/** S7+S8 — drop project-instructions / git-status blocks from the assembled system prompt. */
export function applySystemPromptFilters(systemPrompt, definition) {
    let next = systemPrompt;
    if (definition.omitProjectInstructions) {
        next = stripXmlBlock(next, "agents-md");
        next = stripXmlBlock(next, "project-instructions");
    }
    if (definition.omitGitStatus) {
        next = stripXmlBlock(next, "git-status");
        next = stripXmlBlock(next, "gitStatus");
    }
    return next.trimEnd();
}
function stripXmlBlock(input, tag) {
    const escaped = tag.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
    const re = new RegExp(`(?:^|\\n)\\s*<${escaped}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${escaped}>\\s*`, "g");
    return input.replace(re, "\n");
}
