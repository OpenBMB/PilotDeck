import { logCaughtError } from "../../../composition/catchLogging.js";
import { spawn } from "node:child_process";
import { connectRemoteGatewayIfAvailable } from "../../../gateway/index.js";
import { applyTuiEvent, createTuiRenderState } from "./tui-render.js";
import React from "react";
import { render } from "ink";
import { TuiApp } from "./app/TuiApp.js";
export class TuiChannel {
    options;
    channelKey = "tui";
    state = createTuiRenderState();
    stopped = false;
    instance;
    constructor(options = {}) {
        this.options = options;
    }
    async start(deps) {
        const { gateway, connection } = await this.resolveGateway(deps.gateway);
        if (this.options.interactive === false) {
            return { stop: async () => this.stop() };
        }
        const appProps = {
            gateway,
            connection,
            projectKey: this.options.projectKey,
            sessionKey: this.options.sessionKey,
            model: this.options.model,
            cwd: this.options.cwd,
            serverUrl: this.options.serverUrl ?? (connection === "remote" ? this.options.probe && typeof this.options.probe === "object" ? this.options.probe.url : undefined : undefined),
            onViewOutput: async (path) => {
                this.instance?.unmount();
                const pager = process.env.PAGER || "less";
                try {
                    const child = spawn(pager, [path], { stdio: "inherit" });
                    await new Promise((resolve) => child.on("exit", () => resolve()));
                }
                catch (caughtError) {
                    logCaughtError("adapters/channel/tui/TuiChannel.TuiChannel.start.appProps:48", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey })); /* pager failed, continue */
                }
                this.instance = render(React.createElement(TuiApp, appProps));
            },
        };
        this.instance = render(React.createElement(TuiApp, appProps));
        await this.instance.waitUntilExit();
        return { stop: async () => this.stop() };
    }
    async submit(gateway, message) {
        for await (const event of gateway.submitTurn({
            sessionKey: this.options.sessionKey ?? defaultTuiSessionKey(this.options.projectKey),
            channelKey: "tui",
            projectKey: this.options.projectKey,
            message,
        })) {
            applyTuiEvent(this.state, event);
        }
        return this.state;
    }
    async resolveGateway(fallback) {
        if (this.options.probe === false) {
            return { gateway: fallback, connection: "in_process" };
        }
        const remote = await connectRemoteGatewayIfAvailable({ ...this.options.probe, timeoutMs: 200 });
        return remote ? { gateway: remote, connection: "remote" } : { gateway: fallback, connection: "in_process" };
    }
    async stop() {
        this.stopped = true;
        this.instance?.unmount();
    }
}
export function defaultTuiSessionKey(projectKey = process.cwd()) {
    return `tui:project=${projectKey}:default`;
}
