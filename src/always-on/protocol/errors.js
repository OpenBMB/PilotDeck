export class AlwaysOnError extends Error {
    code;
    details;
    constructor(code, message, details) {
        super(message);
        this.name = "AlwaysOnError";
        this.code = code;
        this.details = details;
    }
}
