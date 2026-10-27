// Native companion evidence; intentionally not part of a serialized Context Port.
const nativePreparationEvidence = new WeakMap();
export function recordNativeContextPreparation(result, evidence) {
    try {
        nativePreparationEvidence.set(result, structuredClone(evidence));
    }
    catch { /* Optional native evidence cannot change Context preparation. */ }
}
export function readNativeContextPreparation(result) {
    const evidence = nativePreparationEvidence.get(result);
    return evidence && structuredClone(evidence);
}
