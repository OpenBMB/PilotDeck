import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
let executeCodeTransportOverride;
export function setExecuteCodeTransportOverrideForTests(kind) {
    executeCodeTransportOverride = kind;
}
/** Native provider for local UDS/TCP execute_code transport resources. */
export function createNodeExecutionTransportPort() {
    return {
        create() {
            const kind = executeCodeTransportOverride ?? (process.platform === "win32" ? "tcp" : "uds");
            if (kind === "tcp") {
                return {
                    kind,
                    host: "127.0.0.1",
                    port: 0,
                    token: randomBytes(32).toString("hex"),
                };
            }
            return {
                kind,
                socketPath: path.join(process.platform === "darwin" ? "/tmp" : tmpdir(), `pilotdeck_rpc_${process.pid}_${Date.now()}_${Math.random().toString(16).slice(2)}.sock`),
            };
        },
        async cleanup(transport) {
            if (transport.kind === "uds") {
                await rm(transport.socketPath, { force: true });
            }
        },
    };
}
