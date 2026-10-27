import { randomUUID } from "node:crypto";
import { sameModelInvocationAccounting } from "../../../session/events/ModelInvocationSettlement.js";
import { modelInvocationIdentityFromContext } from "./accountingModelInvokerPort.js";
import { modelExecutionDeadline } from "./modelExecutionDeadline.js";
import { logLoopCatch } from "../../loop/catchLogging.js";
/** 宿主模型模块直接装配路由、计量及辅助模型服务，不经过循环 capabilities 聚合。 */
export function createHostModelServices(dependencies, cwd, options = {}) {
    const { router, tokenAccounting, ports } = dependencies;
    const metadata = ports?.metadata ?? Object.freeze({
        getModelMaxContextTokens: dependencies.getModelMaxContextTokens,
        getModelMaxOutputTokens: dependencies.getModelMaxOutputTokens,
        getModelTokenLimits: dependencies.getModelTokenLimits,
        getModelProtocol: dependencies.getModelProtocol,
        getModelSupportsPromptCache: dependencies.getModelSupportsPromptCache,
    });
    const budget = ports?.budget ?? (tokenAccounting || router?.estimateUsageCost ? Object.freeze({
        ...(tokenAccounting?.estimateRequestInput ? {
            estimateRequestInput: tokenAccounting.estimateRequestInput.bind(tokenAccounting),
        } : {}),
        ...(tokenAccounting?.evaluateRequestBudget ? {
            evaluateRequestBudget: tokenAccounting.evaluateRequestBudget.bind(tokenAccounting),
        } : {}),
        ...(router?.estimateUsageCost ? { estimateUsageCost: router.estimateUsageCost.bind(router) } : {}),
    }) : undefined);
    const routing = ports?.routing ? {
        invalidateSticky: ports.routing.invalidateSticky?.bind(ports.routing),
        ...(ports.routing.materializeRequest ? {
            materializeRequest: (prepared, request) => ports.routing.materializeRequest(prepared.opaque, request),
        } : {}),
    } : router ? {
        invalidateSticky: router.invalidateSticky?.bind(router),
        materializeRequest: (prepared, request) => router.materializeRequest
            ? router.materializeRequest(prepared.opaque, request)
            : { ...request, provider: prepared.provider, model: prepared.model },
    } : undefined;
    const auxiliary = ports?.auxiliaryModel ?? createAuxiliaryModelPort(options.auxiliaryModelOwnerFactory);
    return { metadata, budget, routing, auxiliary };
}
function createAuxiliaryModelPort(factory, parent) {
    return Object.freeze({
        stream: (request, signal) => streamAuxiliaryModel(factory, parent, request, signal),
        forExecution: (execution) => createAuxiliaryModelPort(factory, { ...execution }),
        // The legacy turn binding cannot grant a native operation owner.
        forTurn: () => createAuxiliaryModelPort(factory),
    });
}
async function* streamAuxiliaryModel(factory, parent, request, signal) {
    let owner;
    let context;
    let deadline;
    let prepared;
    let iterator;
    let completed = false;
    const controller = new AbortController();
    const errors = [];
    const recordError = (stage, error, cleanup = false) => {
        logLoopCatch(`model:host-auxiliary-${stage}`, error, cleanup ? "warn" : context?.abortSignal?.aborted || signal?.aborted || parent?.abortSignal?.aborted ? "debug" : "error", context ?? parent);
        errors.push(error);
    };
    try {
        if (!factory || !parent || [parent.sessionId, parent.turnId, parent.runId, parent.operationId]
            .some(value => typeof value !== "string" || !value.trim())) {
            throw auxiliaryError("AUXILIARY_MODEL_OWNER_UNAVAILABLE", "Host auxiliary model requires its original execution and owner factory.");
        }
        const invocationId = `${parent.runId}:auxiliary:${randomUUID()}`;
        context = {
            ...parent,
            invocationId,
            ...(parent.idempotencyKey ? { idempotencyKey: `${parent.idempotencyKey}:${invocationId}` } : {}),
            abortSignal: AbortSignal.any([controller.signal, parent.abortSignal, signal]
                .filter((value) => value !== undefined)),
            modelOverride: { provider: request.provider, model: request.model },
        };
        deadline = modelExecutionDeadline(context);
        context.abortSignal = deadline.signal;
        owner = factory({ ...parent, abortSignal: context.abortSignal });
        const port = owner.modelPort;
        if (typeof port?.prepare !== "function" || typeof port.stream !== "function"
            || typeof port.settleInvocation !== "function" || typeof port.queryInvocationAccounting !== "function"
            || typeof port.consumeAccounting !== "function") {
            throw auxiliaryError("AUXILIARY_MODEL_OWNER_UNAVAILABLE", "Host auxiliary model requires settlement, original query and strict consumer.");
        }
        const usageModes = port.preparedUsageModes?.filter(mode => mode === "snapshot" || mode === "delta");
        prepared = await port.prepare({ request, context, ...(usageModes?.length ? { usageModes } : {}) });
        context.abortSignal?.throwIfAborted();
        iterator = port.stream({ prepared, context })[Symbol.asyncIterator]();
        while (true) {
            context.abortSignal?.throwIfAborted();
            const next = await iterator.next();
            if (next.done) {
                completed = true;
                break;
            }
            context.abortSignal?.throwIfAborted();
            yield next.value;
        }
        context.abortSignal?.throwIfAborted();
    }
    catch (error) {
        recordError("stream", error);
    }
    finally {
        // A consumer return must await the underlying iterator's complete cleanup,
        // including events yielded by finally blocks, before settling its bill.
        if (!completed && iterator) {
            controller.abort(context?.abortSignal?.reason ?? "auxiliary_model_stream_closed");
            try {
                let next = iterator.return ? await iterator.return() : await iterator.next();
                while (!next.done)
                    next = await iterator.next();
            }
            catch (error) {
                recordError("drain", error, true);
            }
        }
        if (prepared && owner && context) {
            try {
                const port = owner.modelPort;
                const accounting = await port.settleInvocation({ prepared, context });
                if (!accounting || accounting.invocationId !== context.invocationId) {
                    throw auxiliaryError("AUXILIARY_MODEL_ACCOUNTING_UNCONFIRMED", "Auxiliary invocation accounting is unavailable or has another identity.");
                }
                const confirmed = await port.queryInvocationAccounting(modelInvocationIdentityFromContext(context));
                if (confirmed.state !== "settled" || !sameModelInvocationAccounting(confirmed.accounting, accounting)) {
                    throw auxiliaryError("AUXILIARY_MODEL_ACCOUNTING_UNCONFIRMED", "Auxiliary accounting is not confirmed by its original owner.");
                }
                await port.consumeAccounting(accounting, context);
            }
            catch (error) {
                recordError("accounting", error);
            }
        }
        if (owner) {
            try {
                await owner.dispose();
            }
            catch (error) {
                recordError("dispose", error, true);
            }
        }
        deadline?.dispose();
        const failures = [...new Set(errors)];
        if (failures.length === 1)
            throw failures[0];
        if (failures.length > 1) {
            throw new AggregateError(failures, "Auxiliary model invocation finalization failed.", { cause: failures[0] });
        }
    }
}
function auxiliaryError(code, message) {
    return Object.assign(new Error(message), { code });
}
