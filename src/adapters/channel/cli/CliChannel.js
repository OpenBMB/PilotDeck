import { createInterface } from "node:readline/promises";
import { stdin as defaultInput, stdout as defaultOutput, stderr as defaultError } from "node:process";
import { connectRemoteGatewayIfAvailable } from "../../../gateway/index.js";
import { renderCliEvent } from "./cli-render.js";
export class CliChannel {
    options;
    channelKey = "cli";
    stopped = false;
    constructor(options = {}) {
        this.options = options;
    }
    async start(deps) {
        const gateway = await this.resolveGateway(deps.gateway);
        const prompt = this.options.argv?.join(" ").trim();
        if (prompt) {
            await this.submitAndRender(gateway, prompt);
        }
        else {
            await this.runInteractive(gateway);
        }
        return { stop: async () => this.stop() };
    }
    async resolveGateway(fallback) {
        if (this.options.probe === false) {
            return fallback;
        }
        const remote = await connectRemoteGatewayIfAvailable(this.options.probe);
        if (remote) {
            return remote;
        }
        this.writeError("[pilotdeck] gateway server unavailable; using in-process mode.\n");
        return fallback;
    }
    async runInteractive(gateway) {
        const rl = createInterface({
            input: this.options.input ?? defaultInput,
            output: this.options.output ?? defaultOutput,
            terminal: false,
        });
        try {
            for await (const line of rl) {
                if (this.stopped) {
                    break;
                }
                const text = line.trim();
                if (!text) {
                    continue;
                }
                await this.submitAndRender(gateway, text);
                this.writeOutput("\n");
            }
        }
        finally {
            rl.close();
        }
    }
    async submitAndRender(gateway, message) {
        const input = {
            sessionKey: this.options.sessionKey ?? defaultCliSessionKey(this.options.projectKey),
            channelKey: "cli",
            projectKey: this.options.projectKey,
            message,
            // The plain CLI stream has no mid-turn answer path for elicitation or
            // permission prompts; avoid exposing tools that would park the turn.
            canPrompt: false,
        };
        for await (const event of gateway.submitTurn(input)) {
            const rendered = renderCliEvent(event);
            if (rendered) {
                this.writeOutput(rendered);
            }
        }
    }
    async stop() {
        this.stopped = true;
    }
    writeOutput(value) {
        (this.options.output ?? defaultOutput).write(value);
    }
    writeError(value) {
        (this.options.error ?? defaultError).write(value);
    }
}
export function defaultCliSessionKey(projectKey = process.cwd()) {
    return `cli:project=${projectKey}:default`;
}
