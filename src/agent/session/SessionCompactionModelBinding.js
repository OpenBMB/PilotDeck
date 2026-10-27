export const COMPACTION_MODEL_NOT_BOUND = "COMPACTION_MODEL_NOT_BOUND";
export const COMPACTION_MODEL_DISPOSED = "COMPACTION_MODEL_DISPOSED";
export const COMPACTION_ACCOUNTING_CONSUMER_REQUIRED = "COMPACTION_ACCOUNTING_CONSUMER_REQUIRED";
export function createSessionCompactionModelBinding() {
    let modelPort;
    let consumer;
    let disposed = false;
    const resolveModelPort = () => {
        if (disposed)
            throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction model binding is disposed.");
        if (!modelPort)
            throw compactionBindingError(COMPACTION_MODEL_NOT_BOUND, "Compaction model binding is not bound.");
        if (!consumer)
            throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is unavailable.");
        return modelPort;
    };
    const consumeAccounting = async (accounting, context) => {
        if (disposed)
            throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction accounting binding is disposed.");
        if (!consumer)
            throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is unavailable.");
        await consumer(accounting, context);
    };
    return Object.freeze({
        resolveModelPort,
        consumeAccounting,
        bind(input) {
            if (disposed)
                throw compactionBindingError(COMPACTION_MODEL_DISPOSED, "Compaction model binding is disposed.");
            if (modelPort)
                throw new Error("Compaction model binding is already bound.");
            if (typeof input.modelPort.prepare !== "function" || typeof input.modelPort.stream !== "function") {
                throw new TypeError("Compaction model binding requires a model port.");
            }
            if (input.consumeAccounting !== undefined && typeof input.consumeAccounting !== "function") {
                throw compactionBindingError(COMPACTION_ACCOUNTING_CONSUMER_REQUIRED, "Compaction accounting consumer is invalid.");
            }
            modelPort = input.modelPort;
            consumer = input.consumeAccounting;
        },
        dispose() {
            disposed = true;
            modelPort = undefined;
            consumer = undefined;
        },
    });
}
function compactionBindingError(code, message) {
    return Object.assign(new Error(message), { code });
}
