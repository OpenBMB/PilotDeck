const SECRET_KEY_PATTERN = /(apiKey|authorization|cookie|token|secret|password|credential)/i;
export function redactConfig(value) {
    return redactValue(value, undefined);
}
function redactValue(value, key) {
    if (key && SECRET_KEY_PATTERN.test(key)) {
        return "<redacted>";
    }
    if (Array.isArray(value)) {
        return value.map((item) => redactValue(item, undefined));
    }
    if (value && typeof value === "object") {
        const output = {};
        for (const [entryKey, entryValue] of Object.entries(value)) {
            output[entryKey] = redactValue(entryValue, entryKey);
        }
        return output;
    }
    return value;
}
