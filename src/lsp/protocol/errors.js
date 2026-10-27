export class LspError extends Error {
    code;
    constructor(message, code, options) {
        super(message, options);
        this.name = "LspError";
        this.code = code;
    }
}
