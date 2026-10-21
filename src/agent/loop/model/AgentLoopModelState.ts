/** 模型路由级易失状态：实例内维护校准与限额，只将会话字段导出给 runner。 */
import type { TokenCalibrationBaseline } from "../../../context/index.js";
import { actualInputTokensFromUsage } from "../../../context/index.js";
import type { CanonicalModelRequest, CanonicalUsage } from "../../../model/index.js";
import type { AgentRuntimeConfig } from "../../runtime/AgentRuntimeConfig.js";
import type { AgentTurnCapabilities } from "../AgentTurnCapabilities.js";

/** 限额按 provider/model 隔离；区分单次尝试、本次提交和会话级恢复状态。 */
type AgentLoopTokenCap = {
  maxContextTokens?: number;
  /** 会话级输出恢复目标，通过模型状态快照延续到后续 sidecar 子执行。 */
  sessionMaxOutputTokens?: number;
  /** 本次提交内请求提高的输出额度；下一次 run 开始时清除。 */
  requestedMaxOutputTokens?: number;
  /** 仅覆盖下一次准备好的请求，应用后立即清除。 */
  attemptMaxOutputTokens?: number;
  hardMaxOutputTokens?: number;
};

/**
 * 会话内的易失模型状态，与宿主持久化的文件 checkpoint 分开管理。
 * runner 可在连续子执行之间传递该状态；会话恢复时则从常规保守基线开始。
 */
export type AgentLoopModelSessionState = {
  tokenCalibration?: TokenCalibrationBaseline[];
  tokenCaps?: Array<{
    provider: string;
    model: string;
    maxContextTokens?: number;
    sessionMaxOutputTokens?: number;
    hardMaxOutputTokens?: number;
  }>;
};
export class AgentLoopModelState {
  private readonly tokenCalibrationByRoute = new Map<string, TokenCalibrationBaseline>();
  private readonly tokenCapsByRoute = new Map<string, AgentLoopTokenCap>();
  constructor(
    private readonly config: Pick<AgentRuntimeConfig, "provider" | "model" | "isSubagent" | "subagentModel" | "maxContextTokens" | "maxOutputTokens" | "requestMaxOutputTokens">,
    private readonly metadata: AgentTurnCapabilities["model"]["metadata"],
    state?: AgentLoopModelSessionState,
  ) {
    if (config.requestMaxOutputTokens !== undefined
      && (!Number.isSafeInteger(config.requestMaxOutputTokens) || config.requestMaxOutputTokens <= 0)) {
      throw new TypeError("requestMaxOutputTokens must be a positive safe integer.");
    }
    this.restoreModelSessionState(state);
  }

  clearCalibration(): void { this.tokenCalibrationByRoute.clear(); }

  /** 只导出会话级模型状态；单次尝试和本次提交的输出覆盖不跨 sidecar 执行传递。 */
  snapshotModelSessionState(): AgentLoopModelSessionState {
    const tokenCalibration = [...this.tokenCalibrationByRoute.values()].map((calibration) => ({ ...calibration }));
    const tokenCaps = [...this.tokenCapsByRoute.entries()].flatMap(([key, cap]) => {
      if (cap.maxContextTokens === undefined
        && cap.sessionMaxOutputTokens === undefined
        && cap.hardMaxOutputTokens === undefined) return [];
      const [provider, model] = key.split("\u0000");
      if (!provider || !model) return [];
      return [{
        provider,
        model,
        ...(cap.maxContextTokens !== undefined ? { maxContextTokens: cap.maxContextTokens } : {}),
        ...(cap.sessionMaxOutputTokens !== undefined ? { sessionMaxOutputTokens: cap.sessionMaxOutputTokens } : {}),
        ...(cap.hardMaxOutputTokens !== undefined ? { hardMaxOutputTokens: cap.hardMaxOutputTokens } : {}),
      }];
    });
    return {
      ...(tokenCalibration.length > 0 ? { tokenCalibration } : {}),
      ...(tokenCaps.length > 0 ? { tokenCaps } : {}),
    };
  }

  /** 只恢复会话级字段，不恢复上一次模型尝试的输出覆盖或重试计数。 */
  private restoreModelSessionState(state: AgentLoopModelSessionState | undefined): void {
    for (const calibration of state?.tokenCalibration ?? []) {
      this.tokenCalibrationByRoute.set(tokenCalibrationKey(calibration.provider, calibration.model), { ...calibration });
    }
    for (const cap of state?.tokenCaps ?? []) {
      this.tokenCapsByRoute.set(this.tokenCapKey(cap.provider, cap.model), {
        ...(cap.maxContextTokens !== undefined ? { maxContextTokens: cap.maxContextTokens } : {}),
        ...(cap.sessionMaxOutputTokens !== undefined ? { sessionMaxOutputTokens: cap.sessionMaxOutputTokens } : {}),
        ...(cap.hardMaxOutputTokens !== undefined ? { hardMaxOutputTokens: cap.hardMaxOutputTokens } : {}),
      });
    }
  }

  budgetCalibrationFor(provider: string | undefined, model: string | undefined): TokenCalibrationBaseline | undefined {
    const calibration = provider && model ? this.tokenCalibrationByRoute.get(tokenCalibrationKey(provider, model)) : undefined;
    return calibration ? { ...calibration } : undefined;
  }

  /** 保存实际输入用量与本地估算的基线；调用方先确认用量确属同一个请求。 */
  recordTokenCalibration(
    request: CanonicalModelRequest,
    usage: CanonicalUsage | undefined,
    estimatedInputTokens: number | undefined,
  ): void {
    const actualInputTokens = actualInputTokensFromUsage(usage);
    if (actualInputTokens === undefined || estimatedInputTokens === undefined || estimatedInputTokens <= 0) {
      return;
    }
    this.tokenCalibrationByRoute.set(tokenCalibrationKey(request.provider, request.model), {
      provider: request.provider,
      model: request.model,
      actualInputTokens,
      estimatedInputTokens,
    });
  }

  /** 为上下文预算预留当前输出额度；尚未路由时按配置中的模型计算。 */
  getReservedOutputTokens(provider?: string, model?: string): number {
    if (provider && model) {
      return this.currentMaxOutputTokens(provider, model) ?? 0;
    }
    return this.currentMaxOutputTokens(this.config.provider, this.config.model) ?? 0;
  }

  private tokenCapKey(provider: string, model: string): string {
    return tokenCalibrationKey(provider, model);
  }

  getModelTokenLimits(provider: string, model: string): { maxContextTokens?: number; maxOutputTokens?: number } | undefined {
    const combined = this.metadata.getModelTokenLimits?.(provider, model);
    if (combined) return combined;
    const maxContextTokens = this.metadata.getModelMaxContextTokens?.(provider, model);
    const maxOutputTokens = this.metadata.getModelMaxOutputTokens?.(provider, model);
    if (maxContextTokens === undefined && maxOutputTokens === undefined) return undefined;
    return { maxContextTokens, maxOutputTokens };
  }

  /** 按恢复限额、子代理基线、配置和模型元数据依次选取上下文上限。 */
  currentMaxContextTokens(provider: string, model: string): number {
    const transient = this.tokenCapsByRoute.get(this.tokenCapKey(provider, model))?.maxContextTokens;
    return transient
      ?? this.getBaselineSubagentTokenLimits(provider, model)?.maxContextTokens
      ?? this.currentConfigMaxContextTokens()
      ?? this.metadata.getModelMaxContextTokens?.(provider, model)
      ?? this.getModelTokenLimits(provider, model)?.maxContextTokens
      ?? 1_000_000;
  }

  /** 有独立模型配置的子代理先用宽松预算；实际模型确定后再按路由复核。 */
  preRoutingMaxContextTokens(): number {
    if (this.config.isSubagent && this.config.subagentModel) {
      return 1_000_000;
    }
    return this.currentMaxContextTokens(this.config.provider, this.config.model);
  }

  /** 按尝试→提交→会话→配置选请求额度，再受恢复硬上限和已知模型上限约束。 */
  currentMaxOutputTokens(provider: string, model: string): number | undefined {
    const transient = this.tokenCapsByRoute.get(this.tokenCapKey(provider, model));
    const modelMaxOutputTokens = this.getModelTokenLimits(provider, model)?.maxOutputTokens;
    const requested = transient?.attemptMaxOutputTokens
      ?? transient?.requestedMaxOutputTokens
      ?? transient?.sessionMaxOutputTokens
      ?? this.getBaselineSubagentTokenLimits(provider, model)?.maxOutputTokens
      ?? this.currentConfigMaxOutputTokens();
    const candidates = [requested, transient?.hardMaxOutputTokens, this.config.requestMaxOutputTokens]
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
    if (candidates.length > 0 && typeof modelMaxOutputTokens === "number" && Number.isFinite(modelMaxOutputTokens) && modelMaxOutputTokens > 0) {
      candidates.push(modelMaxOutputTokens);
    }
    return candidates.length > 0 ? Math.min(...candidates.map((value) => Math.floor(value))) : undefined;
  }

  /** 子代理基线仅适用于相同 provider/model，避免把原模型限额套到回退模型。 */
  private getBaselineSubagentTokenLimits(provider: string, model: string): { maxContextTokens?: number; maxOutputTokens?: number } | undefined {
    if (this.config.isSubagent !== true) {
      return undefined;
    }
    const baseline = this.config.subagentModel;
    if (!baseline || baseline.provider !== provider || baseline.model !== model) {
      return undefined;
    }
    return {
      maxContextTokens: baseline.maxContextTokens,
      maxOutputTokens: baseline.maxOutputTokens,
    };
  }

  /** 子代理有独立模型基线时，不继承主代理配置中的上下文限额。 */
  private currentConfigMaxContextTokens(): number | undefined {
    if (this.config.isSubagent && this.config.subagentModel) {
      return undefined;
    }
    return this.config.maxContextTokens;
  }

  /** 子代理有独立模型基线时，不继承主代理配置中的输出限额。 */
  private currentConfigMaxOutputTokens(): number | undefined {
    if (this.config.isSubagent && this.config.subagentModel) {
      return undefined;
    }
    return this.config.maxOutputTokens;
  }

  /** 只合并本次调整的限额字段，保留同一路由已学到的其他约束。 */
  updateTokenCaps(provider: string, model: string, cap: AgentLoopTokenCap): void {
    const key = this.tokenCapKey(provider, model);
    const previous = this.tokenCapsByRoute.get(key) ?? {};
    this.tokenCapsByRoute.set(key, { ...previous, ...cap });
  }

  /** 单次尝试的覆盖消费后清除；提交级提高额度和会话恢复目标继续生效。 */
  consumeAttemptOutputCap(provider: string, model: string): void {
    const key = this.tokenCapKey(provider, model);
    const previous = this.tokenCapsByRoute.get(key);
    if (!previous || previous.attemptMaxOutputTokens === undefined) return;
    const { attemptMaxOutputTokens: _attemptMaxOutputTokens, ...rest } = previous;
    this.tokenCapsByRoute.set(key, rest);
  }

  /** 新提交只清除短期覆盖；已学到的上下文/输出硬上限和会话恢复目标继续保留。 */
  beginRun(): void {
    for (const [key, cap] of this.tokenCapsByRoute) {
      const {
        requestedMaxOutputTokens: _requestedMaxOutputTokens,
        attemptMaxOutputTokens: _attemptMaxOutputTokens,
        ...sessionCaps
      } = cap;
      if (sessionCaps.maxContextTokens === undefined
        && sessionCaps.sessionMaxOutputTokens === undefined
        && sessionCaps.hardMaxOutputTokens === undefined) {
        this.tokenCapsByRoute.delete(key);
      } else {
        this.tokenCapsByRoute.set(key, sessionCaps);
      }
    }
  }

  /** 将限额落到实际路由请求；没有显式重试覆盖时，保留端口准备的更小输出额度。 */
  applyTokenCapsToRequest(request: CanonicalModelRequest, provider: string, model: string): CanonicalModelRequest {
    const maxOutputTokens = this.currentMaxOutputTokens(provider, model);
    const transient = this.tokenCapsByRoute.get(this.tokenCapKey(provider, model));
    // 恢复流程的显式覆盖可以改变本次额度；会话恢复目标仅作为默认值，
    // 常规请求仍尊重端口在准备阶段主动设置的更小额度。
    const attemptOverride = transient?.attemptMaxOutputTokens
      ?? transient?.requestedMaxOutputTokens;
    const preparedCap = request.maxOutputTokens;
    const effectiveMaxOutputTokens = attemptOverride === undefined
      && typeof preparedCap === "number" && Number.isFinite(preparedCap) && preparedCap > 0
      && maxOutputTokens !== undefined
      ? Math.min(maxOutputTokens, Math.floor(preparedCap))
      : maxOutputTokens ?? preparedCap;
    return {
      ...request,
      provider,
      model,
      ...(effectiveMaxOutputTokens !== undefined ? { maxOutputTokens: effectiveMaxOutputTokens } : {}),
    };
  }
}

function tokenCalibrationKey(provider: string, model: string): string {
  return `${provider}\u0000${model}`;
}
