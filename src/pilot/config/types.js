export class PilotConfigError extends Error {
    code;
    diagnostics;
    name = "PilotConfigError";
    constructor(code, message, diagnostics = []) {
        super(message);
        this.code = code;
        this.diagnostics = diagnostics;
    }
}
