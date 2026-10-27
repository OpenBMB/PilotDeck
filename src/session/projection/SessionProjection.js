export function requireSessionProjectionValue(snapshot, name) {
    if (!Object.prototype.hasOwnProperty.call(snapshot.values, name)) {
        throw new Error(`Session projection is not available: ${name}`);
    }
    return snapshot.values[name];
}
