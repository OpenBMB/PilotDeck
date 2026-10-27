import { requestFingerprint } from "../../../../model/streaming/requestFingerprint.js";
/** 校准只观察已确认的实际模型请求；运行中取消或 provider 重写请求时不更新基线。 */
export function createModelCalibrationPolicy(env, budget) {
    let request;
    let estimate;
    let fingerprint;
    return { hooks: {
            async beforeModel(view) {
                request = structuredClone(view.request);
                estimate = await budget?.estimateRequestInput?.(request);
                fingerprint = requestFingerprint(request);
                return {};
            },
            afterModel(view) {
                const response = view.modelOutcome;
                const actual = response.executedRequest;
                if (response.type === "completed" && response.calibrationUsage && actual?.provider === request.provider && actual.model === request.model && actual.fingerprint === fingerprint) {
                    env.modelState.recordTokenCalibration(request, structuredClone(response.calibrationUsage), estimate);
                }
                return {};
            },
        } };
}
