/** Capture exactly the JSON value persisted by the transcript before awaiting its owner. */
export function snapshotCandidate(value) {
    validateCandidate(value, new Set());
    return freezeCandidate(JSON.parse(JSON.stringify(value)));
}
function validateCandidate(value, seen) {
    if (value === null || typeof value === "string" || typeof value === "boolean")
        return;
    if (typeof value === "number" && Number.isFinite(value))
        return;
    if (typeof value !== "object")
        throw new TypeError("Candidate contains a non-JSON value.");
    if (seen.has(value))
        throw new TypeError("Candidate contains a cycle.");
    if (!Array.isArray(value) && ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
        throw new TypeError("Candidate must contain only plain JSON objects.");
    }
    seen.add(value);
    if (Array.isArray(value)) {
        for (let index = 0; index < value.length; index += 1) {
            if (!(index in value))
                throw new TypeError("Candidate contains a sparse array.");
            validateCandidate(value[index], seen);
        }
    }
    else {
        for (const key of Reflect.ownKeys(value)) {
            const descriptor = Object.getOwnPropertyDescriptor(value, key);
            if (typeof key !== "string" || !descriptor?.enumerable || !("value" in descriptor)) {
                throw new TypeError("Candidate contains a non-JSON field.");
            }
            if (descriptor.value !== undefined)
                validateCandidate(descriptor.value, seen);
        }
    }
    seen.delete(value);
}
function freezeCandidate(value) {
    if (value && typeof value === "object") {
        for (const child of Object.values(value))
            freezeCandidate(child);
        Object.freeze(value);
    }
    return value;
}
