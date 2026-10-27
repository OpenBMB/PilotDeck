import { projectCompactionBudget } from "../../../context/index.js";
import { snapshotCanonicalModelRequest } from "../../../model/index.js";
import { readHostModelRequestPreparationId } from "../llm/hostModelInvokerPort.js";
/** ContextRuntime consumer whose prompt and recovery policy remain host-owned. */
export function createHostContextRuntime(callModule, binding, methods, uuid = () => Math.random().toString(36).slice(2)) {
    const supported = new Set(methods);
    if (!supported.has("prepare_for_model")) {
        throw new Error("Host context module must support prepare_for_model.");
    }
    const invoke = async (operation, input) => {
        const response = await callModule({
            ...binding,
            requestId: `context-${operation}-${uuid()}`,
            module: "context",
            recordFailure: operation === "prepare_for_model",
            abortSignal: input.abortSignal,
            payload: { operation, input: serializeContextInput(operation, input) },
        });
        if (!response.ok) {
            const failure = new Error(String(response.error?.message ?? response.code ?? `Context module ${operation} failed.`));
            failure.code = response.code;
            throw failure;
        }
        if (!response.payload || !("result" in response.payload)) {
            throw new Error(`Context module ${operation} returned no result.`);
        }
        return response.payload.result;
    };
    const runtime = {
        prepareForModel: (input) => invoke("prepare_for_model", input),
    };
    if (supported.has("apply_tool_results")) {
        runtime.applyToolResults = (input) => invoke("apply_tool_results", input);
    }
    if (supported.has("recover_from_model_error")) {
        runtime.recoverFromModelError = (input) => invoke("recover_from_model_error", input);
    }
    if (supported.has("capture_turn")) {
        runtime.captureTurn = async (input) => {
            await invoke("capture_turn", input);
        };
    }
    if (supported.has("try_auto_compact")) {
        runtime.tryAutoCompact = (input) => invoke("try_auto_compact", input);
    }
    return runtime;
}
function serializeContextInput(operation, input) {
    const source = input;
    const { abortSignal: _abortSignal, budgetEvaluator: _budgetEvaluator, budgetStage: _budgetStage, ...serializable } = source;
    if (operation === "try_auto_compact") {
        const projection = projectCompactionBudget(input);
        const { request, preparation, calibration, ...budgetProjection } = projection;
        const preparationId = request ? readHostModelRequestPreparationId(request) : undefined;
        return {
            ...serializable,
            ...(request ? { budgetRequest: snapshotCanonicalModelRequest(request) } : {}),
            ...(preparationId ? { budgetPreparationId: preparationId } : {}),
            ...(preparation ? { budgetPreparation: preparation } : {}),
            ...(calibration ? { budgetCalibration: calibration } : {}),
            budgetProjection,
        };
    }
    return serializable;
}
