import path from "node:path";
const FILE_WRITE_TOOLS = new Set(["write_file", "edit_file"]);
const FILE_PATH_PATTERN_TOOLS = new Set(["read_file", "send_attachment", "write_file", "edit_file"]);
export function matchPermissionRule(rule, toolName, input, context) {
    if (!matchesToolName(rule.toolName, toolName)) {
        return false;
    }
    if (FILE_WRITE_TOOLS.has(toolName) && !rule.pattern) {
        return isFileInputInsideWorkspace(input, context);
    }
    return rule.pattern ? matchRulePattern(rule, toolName, input, context) : true;
}
function matchesToolName(ruleToolName, toolName) {
    if (ruleToolName === toolName)
        return true;
    return ruleToolName.includes("*") && wildcardToRegExp(ruleToolName).test(toolName);
}
function matchRulePattern(rule, toolName, input, context) {
    if (!rule.pattern)
        return true;
    if (toolName === "bash")
        return matchBashPattern(rule.pattern, input);
    if (FILE_PATH_PATTERN_TOOLS.has(toolName))
        return matchFilePathPattern(rule.pattern, input, context);
    return true;
}
function matchBashPattern(pattern, input) {
    const command = readCommand(input);
    if (!command)
        return false;
    const normalizedPattern = pattern.replace(/:\*$/, "*");
    return wildcardToRegExp(normalizedPattern).test(command);
}
function readCommand(input) {
    if (typeof input === "object" && input !== null && "command" in input) {
        const command = input.command;
        return typeof command === "string" ? command.trim() : "";
    }
    return "";
}
function matchFilePathPattern(pattern, input, context) {
    const filePath = resolveInputFilePath(input, context);
    return filePath ? wildcardToRegExp(normalizePathForPattern(pattern)).test(normalizePathForPattern(filePath)) : false;
}
function isFileInputInsideWorkspace(input, context) {
    const filePath = resolveInputFilePath(input, context);
    if (!filePath || !context)
        return false;
    return [context.cwd, ...context.additionalWorkingDirectories]
        .map((root) => path.resolve(root))
        .some((root) => isPathWithinRoot(filePath, root));
}
function resolveInputFilePath(input, context) {
    const filePath = readFilePath(input);
    if (!filePath || filePath.includes("\0") || !context)
        return undefined;
    return path.resolve(path.isAbsolute(filePath) ? filePath : path.join(context.cwd, filePath));
}
function readFilePath(input) {
    if (typeof input !== "object" || input === null)
        return "";
    const record = input;
    const filePath = record.file_path ?? record.filePath;
    return typeof filePath === "string" ? filePath.trim() : "";
}
function isPathWithinRoot(candidate, root) {
    const relative = path.relative(root, candidate);
    return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
function normalizePathForPattern(value) {
    return value.replace(/\\/g, "/");
}
function wildcardToRegExp(pattern) {
    const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${escaped}$`);
}
