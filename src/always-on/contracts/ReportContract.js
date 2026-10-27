export const REPORT_METADATA_FIRST_LINE = "Always-On Discovery Run Report";
export const REPORT_REQUIRED_SECTIONS = [
    "Plan Reference",
    "Steps Performed",
    "Files Changed",
    "Command Output",
    "Verification Results",
    "Follow-ups",
    "Notes",
];
export function buildFallbackReport(input) {
    const { metadata, title, reason } = input;
    const lines = [
        `# ${title} - Work Report`,
        "",
        `> ${REPORT_METADATA_FIRST_LINE}`,
        `> runId: ${metadata.runId}`,
        `> planId: ${metadata.planId}`,
        `> startedAt: ${metadata.startedAt}`,
        `> finishedAt: ${metadata.finishedAt}`,
        `> outcome: ${metadata.outcome}`,
        `> workspaceStrategy: ${metadata.workspaceStrategy}`,
        `> workspaceHandle: ${metadata.workspaceHandle}`,
        "",
        "## Plan Reference",
        "(unavailable: report tool was not invoked)",
        "",
        "## Steps Performed",
        "(empty)",
        "",
        "## Files Changed",
        "(none recorded)",
        "",
        "## Command Output",
        "(none recorded)",
        "",
        "## Verification Results",
        "- [ ] (unverified) - report tool was not invoked",
        "",
        "## Follow-ups",
        "- Investigate why AlwaysOnReportTool was not called.",
        "",
        "## Notes",
        `- fallback: ${reason}`,
    ];
    if (input.partial && input.partial.trim().length > 0) {
        lines.push("", "## Partial Tool Payload", input.partial.trim());
    }
    return lines.join("\n") + "\n";
}
export function parseReportMarkdown(content, metadata) {
    const fallbacks = [];
    const requiredSet = new Set(REPORT_REQUIRED_SECTIONS);
    const normalized = content.replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    let cursor = 0;
    while (cursor < lines.length && lines[cursor].trim().length === 0)
        cursor += 1;
    const titleLine = lines[cursor] ?? "";
    let title;
    if (titleLine.startsWith("# ")) {
        const titleCandidate = titleLine.slice(2).trim();
        if (requiredSet.has(titleCandidate)) {
            title = "Always-On Discovery Run";
            fallbacks.push("title-missing");
        }
        else {
            title = titleCandidate;
            cursor += 1;
        }
    }
    else {
        title = "Always-On Discovery Run";
        fallbacks.push("title-missing");
    }
    while (cursor < lines.length && lines[cursor].trim().length === 0)
        cursor += 1;
    while (cursor < lines.length && lines[cursor].startsWith(">")) {
        cursor += 1;
    }
    while (cursor < lines.length && lines[cursor].trim().length === 0)
        cursor += 1;
    const sections = {};
    let currentSection = null;
    let buffer = [];
    const flush = () => {
        if (currentSection !== null) {
            sections[currentSection] = buffer.join("\n").replace(/\s+$/u, "");
        }
        currentSection = null;
        buffer = [];
    };
    for (; cursor < lines.length; cursor += 1) {
        const line = lines[cursor];
        if (line.startsWith("## ")) {
            flush();
            currentSection = line.slice(3).trim();
            buffer = [];
            continue;
        }
        if (!line.startsWith("## ") && line.startsWith("# ")) {
            const candidate = line.slice(2).trim();
            if (requiredSet.has(candidate)) {
                flush();
                currentSection = candidate;
                buffer = [];
                fallbacks.push(`h1-downgraded(${candidate})`);
                continue;
            }
        }
        if (currentSection !== null) {
            buffer.push(line);
        }
    }
    flush();
    for (const section of REPORT_REQUIRED_SECTIONS) {
        if (!Object.prototype.hasOwnProperty.call(sections, section)) {
            sections[section] = section === "Notes" ? `- fallback: section-missing(${section})` : "(empty)";
            fallbacks.push(`section-missing(${section})`);
        }
    }
    if (fallbacks.length > 0) {
        const noteLines = sections.Notes.split("\n");
        for (const fallback of fallbacks) {
            const entry = `- fallback: ${fallback}`;
            if (!noteLines.includes(entry)) {
                noteLines.push(entry);
            }
        }
        sections.Notes = noteLines.join("\n");
    }
    return {
        title,
        metadata,
        sections,
        fallbacks,
        rawContent: rebuildReport(title, metadata, sections),
    };
}
export function rebuildReport(title, metadata, sections) {
    const lines = [
        `# ${title}`,
        "",
        `> ${REPORT_METADATA_FIRST_LINE}`,
        `> runId: ${metadata.runId}`,
        `> planId: ${metadata.planId}`,
        `> startedAt: ${metadata.startedAt}`,
        `> finishedAt: ${metadata.finishedAt}`,
        `> outcome: ${metadata.outcome}`,
        `> workspaceStrategy: ${metadata.workspaceStrategy}`,
        `> workspaceHandle: ${metadata.workspaceHandle}`,
    ];
    for (const section of REPORT_REQUIRED_SECTIONS) {
        lines.push("", `## ${section}`, sections[section] ?? "(empty)");
    }
    // append non-required sections at the end (rare case).
    for (const key of Object.keys(sections)) {
        if (!REPORT_REQUIRED_SECTIONS.includes(key)) {
            lines.push("", `## ${key}`, sections[key]);
        }
    }
    return lines.join("\n") + "\n";
}
