/** Validate the JSON-safe model-state projection carried by a sidecar turn. */
// sidecar 输入只接收已知会话字段；路由身份和数值逐项校验后才允许恢复到实例。
export function parseAgentLoopModelSessionStateProjection(value) {
    if (value === undefined || value === null)
        return undefined;
    if (!isPlainRecord(value))
        throw new Error("Invalid sidecar modelState: expected an object.");
    const tokenCalibration = readArray(value.tokenCalibration, "modelState.tokenCalibration").map((entry) => {
        if (!isPlainRecord(entry))
            throw new Error("Invalid sidecar modelState calibration entry.");
        return {
            provider: readNonEmptyString(entry.provider, "modelState calibration provider"),
            model: readNonEmptyString(entry.model, "modelState calibration model"),
            actualInputTokens: readPositiveFiniteNumber(entry.actualInputTokens, "modelState calibration actualInputTokens"),
            estimatedInputTokens: readPositiveFiniteNumber(entry.estimatedInputTokens, "modelState calibration estimatedInputTokens"),
        };
    });
    const tokenCaps = readArray(value.tokenCaps, "modelState.tokenCaps").map((entry) => {
        if (!isPlainRecord(entry))
            throw new Error("Invalid sidecar modelState cap entry.");
        const maxContextTokens = readOptionalPositiveFiniteNumber(entry.maxContextTokens, "modelState cap maxContextTokens");
        const sessionMaxOutputTokens = readOptionalPositiveFiniteNumber(entry.sessionMaxOutputTokens, "modelState cap sessionMaxOutputTokens");
        const hardMaxOutputTokens = readOptionalPositiveFiniteNumber(entry.hardMaxOutputTokens, "modelState cap hardMaxOutputTokens");
        if (maxContextTokens === undefined && sessionMaxOutputTokens === undefined && hardMaxOutputTokens === undefined) {
            throw new Error("Invalid sidecar modelState cap entry without a persistent cap.");
        }
        return {
            provider: readNonEmptyString(entry.provider, "modelState cap provider"),
            model: readNonEmptyString(entry.model, "modelState cap model"),
            ...(maxContextTokens !== undefined ? { maxContextTokens } : {}),
            ...(sessionMaxOutputTokens !== undefined ? { sessionMaxOutputTokens } : {}),
            ...(hardMaxOutputTokens !== undefined ? { hardMaxOutputTokens } : {}),
        };
    });
    return {
        ...(tokenCalibration.length > 0 ? { tokenCalibration } : {}),
        ...(tokenCaps.length > 0 ? { tokenCaps } : {}),
    };
}
/** 将会话级模型状态复制为可跨 sidecar JSON 边界传输的普通对象。 */
export function serializeAgentLoopModelSessionStateProjection(state) {
    return {
        ...(state.tokenCalibration?.length ? { tokenCalibration: state.tokenCalibration.map((entry) => ({ ...entry })) } : {}),
        ...(state.tokenCaps?.length ? { tokenCaps: state.tokenCaps.map((entry) => ({ ...entry })) } : {}),
    };
}
function readArray(value, field) {
    if (value === undefined)
        return [];
    if (!Array.isArray(value))
        throw new Error(`Invalid sidecar ${field}: expected an array.`);
    return value;
}
function isPlainRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value)
        && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function readNonEmptyString(value, field) {
    if (typeof value !== "string" || value.length === 0)
        throw new Error(`Invalid sidecar ${field}.`);
    return value;
}
function readPositiveFiniteNumber(value, field) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        throw new Error(`Invalid sidecar ${field}.`);
    return value;
}
function readOptionalPositiveFiniteNumber(value, field) {
    if (value === undefined)
        return undefined;
    return readPositiveFiniteNumber(value, field);
}
