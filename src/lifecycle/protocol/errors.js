export class PilotDeckLifecycleRuntimeError extends Error {
    code;
    details;
    name = "PilotDeckLifecycleRuntimeError";
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
