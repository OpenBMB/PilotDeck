export class RouterConfigError extends Error {
    code;
    details;
    name = "RouterConfigError";
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
export class RouterRuntimeError extends Error {
    code;
    details;
    name = "RouterRuntimeError";
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
