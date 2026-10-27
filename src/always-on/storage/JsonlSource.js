import { readFile } from "node:fs/promises";
/** Refuse incomplete sources instead of returning an apparently complete subset. */
export async function readJsonlSource(path, accepts = () => true) {
    let raw;
    try {
        raw = await readFile(path, "utf8");
    }
    catch (error) {
        if (error?.code === "ENOENT")
            return [];
        throw error;
    }
    const gap = (line, reason) => Object.assign(new Error(`Incomplete JSONL source ${path}:${line}: ${reason}; recovery is required.`), {
        code: "SOURCE_INCOMPLETE", source: path, line, reason, completeness: "incomplete",
    });
    if (raw && !raw.endsWith("\n"))
        throw gap(raw.split("\n").length, "unterminated_tail");
    const entries = [];
    for (const [index, line] of raw.split("\n").entries()) {
        if (!line.trim())
            continue;
        let value;
        try {
            value = JSON.parse(line);
        }
        catch {
            throw gap(index + 1, "malformed_record");
        }
        if (!accepts(value))
            throw gap(index + 1, "unsupported_record");
        entries.push(value);
    }
    return entries;
}
