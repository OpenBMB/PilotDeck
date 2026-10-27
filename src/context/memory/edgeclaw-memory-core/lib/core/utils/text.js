export function truncate(text, maxLength) {
    if (!text)
        return "";
    if (maxLength <= 0 || text.length <= maxLength)
        return text;
    return `${text.slice(0, maxLength)}...`;
}
export function decodeEscapedUnicodeText(text, decodeCommonEscapes = false) {
    if (!text || !text.includes("\\"))
        return text;
    const hasUnicodeEscapes = /\\u[0-9a-fA-F]{4}/.test(text);
    const hasCommonEscapes = decodeCommonEscapes && /\\[nrt"\\]/.test(text);
    if (!hasUnicodeEscapes && !hasCommonEscapes)
        return text;
    let next = text;
    if (hasUnicodeEscapes) {
        next = next.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
    }
    if (hasCommonEscapes) {
        next = next
            .replace(/\\r/g, "\r")
            .replace(/\\n/g, "\n")
            .replace(/\\t/g, "\t")
            .replace(/\\"/g, "\"")
            .replace(/\\\\/g, "\\");
    }
    return next;
}
export function decodeEscapedUnicodeValue(value, decodeCommonEscapes = false) {
    if (typeof value === "string") {
        return decodeEscapedUnicodeText(value, decodeCommonEscapes);
    }
    if (Array.isArray(value)) {
        return value.map((item) => decodeEscapedUnicodeValue(item, decodeCommonEscapes));
    }
    if (!value || typeof value !== "object")
        return value;
    const entries = Object.entries(value).map(([key, item]) => [
        key,
        decodeEscapedUnicodeValue(item, decodeCommonEscapes),
    ]);
    return Object.fromEntries(entries);
}
export function normalizeText(text) {
    return text.replace(/\s+/g, " ").trim();
}
export function scoreMatch(query, text) {
    const q = normalizeText(query).toLowerCase();
    const t = normalizeText(text).toLowerCase();
    if (!q || !t)
        return 0;
    if (t === q)
        return 1;
    if (t.startsWith(q))
        return 0.92;
    if (t.includes(q))
        return 0.82;
    const qWords = q.split(" ").filter(Boolean);
    if (qWords.length === 0)
        return 0;
    let hits = 0;
    for (const word of qWords) {
        if (t.includes(word))
            hits += 1;
    }
    const wordScore = hits / qWords.length * 0.7;
    const qCompact = q.replace(/\s+/g, "");
    const tCompact = t.replace(/\s+/g, "");
    if (qCompact.length < 2 || tCompact.length < 2)
        return wordScore;
    let gramHits = 0;
    let grams = 0;
    for (let i = 0; i < qCompact.length - 1; i += 1) {
        const gram = qCompact.slice(i, i + 2);
        grams += 1;
        if (tCompact.includes(gram))
            gramHits += 1;
    }
    const gramScore = grams > 0 ? (gramHits / grams) * 0.75 : 0;
    return Math.max(wordScore, gramScore);
}
export function safeJsonParse(raw, fallback) {
    try {
        return JSON.parse(raw);
    }
    catch (error) {
        logMemoryCatch("json-parse", error, "debug");
        return fallback;
    }
}
export function logMemoryCatch(operation, error, level = "warn") {
    try {
        process.stderr.write(`${JSON.stringify({
            source: "edgeclaw-memory",
            operation,
            level,
            error: safeErrorDetails(error),
        })}\n`);
    }
    catch { /* stderr is unavailable; never recurse through diagnostics. */ }
}
function safeErrorDetails(error) {
    const value = error && (typeof error === "object" || typeof error === "function")
        ? error
        : undefined;
    let rawName;
    let rawCode;
    try {
        rawName = value?.name;
    }
    catch {
        rawName = undefined;
    }
    try {
        rawCode = value?.code;
    }
    catch {
        rawCode = undefined;
    }
    const details = { thrownType: typeof error };
    if (typeof rawName === "string" && /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(rawName))
        details.name = rawName;
    if (typeof rawCode === "string" && /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/.test(rawCode))
        details.code = rawCode;
    return details;
}
