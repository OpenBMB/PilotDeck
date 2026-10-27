import { actualInputTokensFromUsage } from "../../../context/index.js";
export class AgentLoopModelState {
    config;
    metadata;
    tokenCalibrationByRoute = new Map();
    tokenCapsByRoute = new Map();
    constructor(config, metadata, state) {
        this.config = config;
        this.metadata = metadata;
        if (config.requestMaxOutputTokens !== undefined
            && (!Number.isSafeInteger(config.requestMaxOutputTokens) || config.requestMaxOutputTokens <= 0)) {
            throw new TypeError("requestMaxOutputTokens must be a positive safe integer.");
        }
        this.restoreModelSessionState(state);
    }
    clearCalibration() { this.tokenCalibrationByRoute.clear(); }
    /** 只导出会话级模型状态；单次尝试和本次提交的输出覆盖不跨 sidecar 执行传递。 */
    snapshotModelSessionState() {
        const tokenCalibration = [...this.tokenCalibrationByRoute.values()].map((calibration) => ({ ...calibration }));
        const tokenCaps = [...this.tokenCapsByRoute.entries()].flatMap(([key, cap]) => {
            if (cap.maxContextTokens === undefined
                && cap.sessionMaxOutputTokens === undefined
                && cap.hardMaxOutputTokens === undefined)
                return [];
            const [provider, model] = key.split("\u0000");
            if (!provider || !model)
                return [];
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
    restoreModelSessionState(state) {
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
    budgetCalibrationFor(provider, model) {
        const calibration = provider && model ? this.tokenCalibrationByRoute.get(tokenCalibrationKey(provider, model)) : undefined;
        return calibration ? { ...calibration } : undefined;
    }
    /** 保存实际输入用量与本地估算的基线；调用方先确认用量确属同一个请求。 */
    recordTokenCalibration(request, usage, estimatedInputTokens) {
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
    getReservedOutputTokens(provider, model) {
        if (provider && model) {
            return this.currentMaxOutputTokens(provider, model) ?? 0;
        }
        return this.currentMaxOutputTokens(this.config.provider, this.config.model) ?? 0;
    }
    tokenCapKey(provider, model) {
        return tokenCalibrationKey(provider, model);
    }
    getModelTokenLimits(provider, model) {
        const combined = this.metadata.getModelTokenLimits?.(provider, model);
        if (combined)
            return combined;
        const maxContextTokens = this.metadata.getModelMaxContextTokens?.(provider, model);
        const maxOutputTokens = this.metadata.getModelMaxOutputTokens?.(provider, model);
        if (maxContextTokens === undefined && maxOutputTokens === undefined)
            return undefined;
        return { maxContextTokens, maxOutputTokens };
    }
    /** 按恢复限额、子代理基线、配置和模型元数据依次选取上下文上限。 */
    currentMaxContextTokens(provider, model) {
        const transient = this.tokenCapsByRoute.get(this.tokenCapKey(provider, model))?.maxContextTokens;
        return transient
            ?? this.getBaselineSubagentTokenLimits(provider, model)?.maxContextTokens
            ?? this.currentConfigMaxContextTokens()
            ?? this.metadata.getModelMaxContextTokens?.(provider, model)
            ?? this.getModelTokenLimits(provider, model)?.maxContextTokens
            ?? 1_000_000;
    }
    /** 有独立模型配置的子代理先用宽松预算；实际模型确定后再按路由复核。 */
    preRoutingMaxContextTokens() {
        if (this.config.isSubagent && this.config.subagentModel) {
            return 1_000_000;
        }
        return this.currentMaxContextTokens(this.config.provider, this.config.model);
    }
    /** 按尝试→提交→会话→配置选请求额度，再受恢复硬上限和已知模型上限约束。 */
    currentMaxOutputTokens(provider, model) {
        const transient = this.tokenCapsByRoute.get(this.tokenCapKey(provider, model));
        const modelMaxOutputTokens = this.getModelTokenLimits(provider, model)?.maxOutputTokens;
        const requested = transient?.attemptMaxOutputTokens
            ?? transient?.requestedMaxOutputTokens
            ?? transient?.sessionMaxOutputTokens
            ?? this.getBaselineSubagentTokenLimits(provider, model)?.maxOutputTokens
            ?? this.currentConfigMaxOutputTokens();
        const candidates = [requested, transient?.hardMaxOutputTokens, this.config.requestMaxOutputTokens]
            .filter((value) => typeof value === "number" && Number.isFinite(value) && value > 0);
        if (candidates.length > 0 && typeof modelMaxOutputTokens === "number" && Number.isFinite(modelMaxOutputTokens) && modelMaxOutputTokens > 0) {
            candidates.push(modelMaxOutputTokens);
        }
        return candidates.length > 0 ? Math.min(...candidates.map((value) => Math.floor(value))) : undefined;
    }
    /** 子代理基线仅适用于相同 provider/model，避免把原模型限额套到回退模型。 */
    getBaselineSubagentTokenLimits(provider, model) {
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
    currentConfigMaxContextTokens() {
        if (this.config.isSubagent && this.config.subagentModel) {
            return undefined;
        }
        return this.config.maxContextTokens;
    }
    /** 子代理有独立模型基线时，不继承主代理配置中的输出限额。 */
    currentConfigMaxOutputTokens() {
        if (this.config.isSubagent && this.config.subagentModel) {
            return undefined;
        }
        return this.config.maxOutputTokens;
    }
    /** 只合并本次调整的限额字段，保留同一路由已学到的其他约束。 */
    updateTokenCaps(provider, model, cap) {
        const key = this.tokenCapKey(provider, model);
        const previous = this.tokenCapsByRoute.get(key) ?? {};
        this.tokenCapsByRoute.set(key, { ...previous, ...cap });
    }
    /** 单次尝试的覆盖消费后清除；提交级提高额度和会话恢复目标继续生效。 */
    consumeAttemptOutputCap(provider, model) {
        const key = this.tokenCapKey(provider, model);
        const previous = this.tokenCapsByRoute.get(key);
        if (!previous || previous.attemptMaxOutputTokens === undefined)
            return;
        const { attemptMaxOutputTokens: _attemptMaxOutputTokens, ...rest } = previous;
        this.tokenCapsByRoute.set(key, rest);
    }
    /** 新提交只清除短期覆盖；已学到的上下文/输出硬上限和会话恢复目标继续保留。 */
    beginRun() {
        for (const [key, cap] of this.tokenCapsByRoute) {
            const { requestedMaxOutputTokens: _requestedMaxOutputTokens, attemptMaxOutputTokens: _attemptMaxOutputTokens, ...sessionCaps } = cap;
            if (sessionCaps.maxContextTokens === undefined
                && sessionCaps.sessionMaxOutputTokens === undefined
                && sessionCaps.hardMaxOutputTokens === undefined) {
                this.tokenCapsByRoute.delete(key);
            }
            else {
                this.tokenCapsByRoute.set(key, sessionCaps);
            }
        }
    }
    /** 将限额落到实际路由请求；没有显式重试覆盖时，保留端口准备的更小输出额度。 */
    applyTokenCapsToRequest(request, provider, model) {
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
function tokenCalibrationKey(provider, model) {
    return `${provider}\u0000${model}`;
}
