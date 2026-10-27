import { readFile } from "node:fs/promises";
/** Native Cron history never acknowledges append over an incomplete source. */
export async function readCronJsonlSource(path, accepts = () => true, required = false) {
    let raw;
    try {
        raw = await readFile(path, "utf8");
    }
    catch (error) {
        if (error?.code === "ENOENT") {
            if (required)
                throw Object.assign(new Error("Required Cron source is missing."), { code: "SOURCE_INCOMPLETE" });
            return [];
        }
        throw error;
    }
    const gap = (line, reason) => Object.assign(new Error(`Incomplete JSONL source ${path}:${line}: ${reason}; recovery is required.`), {
        code: "SOURCE_INCOMPLETE", source: path, line, reason, completeness: "incomplete",
    });
    if (raw && !raw.endsWith("\n"))
        throw gap(raw.split("\n").length, "unterminated_tail");
    const records = [];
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
        records.push(value);
    }
    return records;
}
