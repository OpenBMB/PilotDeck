import { requestFingerprint } from "../../../../model/streaming/requestFingerprint.js";
import type { CanonicalModelRequest } from "../../../../model/index.js";
import type { ModelRecoveryDependencies } from "../../recovery/ModelRecoveryContext.js";
import type { ModelBudgetPort } from "../../AgentTurnCapabilities.js";
import type { LoopPluginInstance } from "../protocol.js";

/** 校准只观察已确认的实际模型请求；运行中取消或 provider 重写请求时不更新基线。 */
export function createModelCalibrationPolicy(env: ModelRecoveryDependencies, budget: ModelBudgetPort | undefined): LoopPluginInstance {
  let request: CanonicalModelRequest;
  let estimate: number | undefined;
  let fingerprint: string;
  return { hooks: {
    async beforeModel(view) {
      request = structuredClone(view.request) as CanonicalModelRequest;
      estimate = await budget?.estimateRequestInput?.(request);
      fingerprint = requestFingerprint(request);
      return {};
    },
    afterModel(view) {
      const response = view.modelOutcome!;
      const actual = response.executedRequest;
      if (response.type === "completed" && response.calibrationUsage && actual?.provider === request.provider && actual.model === request.model && actual.fingerprint === fingerprint) {
        env.modelState.recordTokenCalibration(request, structuredClone(response.calibrationUsage) as never, estimate);
      }
      return {};
    },
  } };
}
