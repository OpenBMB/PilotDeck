import { logCaughtError } from "../diagnostics/catchLog.js";
import { validateSessionEventLog } from "../events/SessionEventLogValidation.js";
/**
 * Build a conversation chain from entryId / parentEntryId links. Mirrors
 * legacy `buildConversationChain()` (select the longest root→leaf path)
 * but produces a flat array instead of a linked list.
 *
 * When entries don't carry entryId (pre-chain transcripts) the function
 * falls back to sequence order — same as `replayTranscriptEntries()`.
 */
export function buildConversationChain(entries) {
    const diagnostics = [];
    try {
        validateSessionEventLog(entries);
    }
    catch (error) {
        logCaughtError("src/session/transcript/TranscriptChain.ts:33 buildConversationChain", error, {});
        return { chain: [], leaves: [], roots: [], orphans: [], diagnostics: [{
                    code: "transcript_entry_invalid", severity: "error",
                    message: error instanceof Error ? error.message : String(error),
                }] };
    }
    const hasChainIds = entries.some((entry) => entry.entryId);
    if (!hasChainIds) {
        return {
            chain: [...entries],
            leaves: entries.length > 0 ? [entries[entries.length - 1]] : [],
            roots: entries.length > 0 ? [entries[0]] : [],
            orphans: [],
            diagnostics: [
                {
                    code: "transcript_entry_invalid",
                    severity: "warning",
                    message: "No entryId found in transcript; falling back to sequence order.",
                },
            ],
        };
    }
    const byId = new Map();
    const childIds = new Set();
    for (const entry of entries) {
        if (entry.entryId) {
            byId.set(entry.entryId, { entry, children: [] });
        }
    }
    const orphans = [];
    for (const entry of entries) {
        if (!entry.entryId)
            continue;
        const parentId = entry.parentEntryId;
        if (!parentId)
            continue;
        const parentNode = byId.get(parentId);
        if (parentNode) {
            const childNode = byId.get(entry.entryId);
            if (childNode) {
                parentNode.children.push(childNode);
                childIds.add(entry.entryId);
            }
        }
        else {
            orphans.push(entry);
            diagnostics.push({
                code: "transcript_entry_invalid",
                severity: "warning",
                message: `Entry ${entry.entryId} references missing parent ${parentId}; treated as orphan.`,
            });
        }
    }
    const roots = entries.filter((entry) => entry.entryId && !childIds.has(entry.entryId));
    if (roots.length === 0) {
        // Circular or all-orphan: fall back to first entry with entryId.
        const firstWithId = entries.find((entry) => entry.entryId);
        if (firstWithId) {
            roots.push(firstWithId);
            diagnostics.push({
                code: "transcript_entry_invalid",
                severity: "warning",
                message: "No root entries found (possible cycle); using first entry as root.",
            });
        }
    }
    const leaves = [];
    for (const [, node] of byId) {
        if (node.children.length === 0) {
            leaves.push(node.entry);
        }
    }
    // Walk the longest path from any root.
    let longestPath = [];
    for (const root of roots) {
        const rootNode = byId.get(root.entryId);
        if (!rootNode)
            continue;
        const path = findLongestPath(rootNode);
        if (path.length > longestPath.length) {
            longestPath = path;
        }
    }
    // Append orphans at the end (legacy `recoverOrphanedParallelToolResults` concept).
    const chainSet = new Set(longestPath.map((entry) => entry.entryId));
    for (const orphan of orphans) {
        if (orphan.entryId && !chainSet.has(orphan.entryId)) {
            longestPath.push(orphan);
        }
    }
    return { chain: longestPath, leaves, roots, orphans, diagnostics };
}
function findLongestPath(root) {
    const stack = [{ node: root, depth: 1 }];
    const parents = new Map();
    let best = root;
    let maximumDepth = 1;
    while (stack.length) {
        const { node, depth } = stack.pop();
        if (depth > maximumDepth) {
            best = node;
            maximumDepth = depth;
        }
        for (const child of [...node.children].reverse()) {
            parents.set(child, node);
            stack.push({ node: child, depth: depth + 1 });
        }
    }
    const path = [];
    for (let current = best; current; current = parents.get(current)) {
        path.push(current.entry);
    }
    return path.reverse();
}
